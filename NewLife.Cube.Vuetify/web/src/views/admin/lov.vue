<template>
  <div class="cube-page">
    <v-card class="cube-card">
      <v-card-title class="d-flex flex-wrap align-center ga-3">
        <v-icon icon="mdi-format-list-bulleted-type" />
        <span class="cube-card-title">{{ t('值集') }}</span>
        <v-spacer />
        <v-btn color="primary" prepend-icon="mdi-plus" @click="openCreate">{{ t('新增') }}</v-btn>
        <v-btn variant="outlined" prepend-icon="mdi-refresh" :loading="loading" @click="load">{{ t('刷新') }}</v-btn>
      </v-card-title>
      <v-divider />
      <v-card-text>
        <div class="d-flex flex-wrap ga-2 mb-3">
          <v-text-field
            v-model="keyword"
            :label="t('关键字')"
            :placeholder="t('请输入关键字')"
            prepend-inner-icon="mdi-magnify"
            variant="outlined"
            density="comfortable"
            hide-details
            clearable
            class="lov-filter"
            @keydown.enter.prevent="reload"
          />
          <v-select
            v-model="typeFilter"
            :items="typeOptions"
            item-title="label"
            item-value="value"
            :label="t('类型')"
            variant="outlined"
            density="comfortable"
            hide-details
            class="lov-type"
            @update:model-value="reload"
          />
          <v-btn color="primary" prepend-icon="mdi-magnify" @click="reload">{{ t('搜索') }}</v-btn>
          <v-btn variant="text" color="error" prepend-icon="mdi-delete" :disabled="!selected.length" @click="removeSelected">
            {{ t('删除选中') }}
          </v-btn>
        </div>

        <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mb-3">{{ error }}</v-alert>

        <v-data-table
          v-model="selected"
          :headers="headers"
          :items="rows"
          :loading="loading"
          item-value="id"
          show-select
          hide-default-footer
          class="cube-scroll"
        >
          <template #item.lovCode="{ item }">
            <span class="cube-mono">{{ item.lovCode || item.id }}</span>
          </template>
          <template #item.enabled="{ item }">
            <v-chip size="small" variant="tonal" :color="item.enabled ? 'success' : 'default'">{{ item.enabled ? t('是') : t('否') }}</v-chip>
          </template>
          <template #item.actions="{ item }">
            <div class="d-flex justify-end">
              <v-btn size="small" variant="text" @click="openEdit(item)">{{ t('编辑') }}</v-btn>
              <v-btn size="small" variant="text" color="error" @click="remove(item)">{{ t('删除') }}</v-btn>
            </div>
          </template>
          <template #bottom>
            <div class="d-flex flex-wrap justify-end align-center pa-2 ga-3">
              <span class="cube-caption">{{ t('共 {count} 条', { count: total }) }}</span>
              <v-pagination v-model="pageIndex" :length="totalPages" density="compact" :total-visible="5" @update:model-value="load" />
            </div>
          </template>
        </v-data-table>
      </v-card-text>
    </v-card>

    <v-dialog v-model="dialogVisible" max-width="560" persistent>
      <v-card>
        <v-card-title>{{ editing ? t('编辑') : t('新增') }}</v-card-title>
        <v-card-text>
          <v-alert v-if="dialogError" type="error" variant="tonal" density="compact" class="mb-3">{{ dialogError }}</v-alert>
          <v-text-field v-model="form.lovCode" label="LovCode" variant="outlined" density="comfortable" class="mb-2" :disabled="editing" />
          <v-text-field v-model="form.name" :label="t('名称')" variant="outlined" density="comfortable" class="mb-2" />
          <v-select
            v-model="form.type"
            :items="typeOptions.filter((item) => item.value)"
            item-title="label"
            item-value="value"
            :label="t('类型')"
            variant="outlined"
            density="comfortable"
            class="mb-2"
          />
          <div class="d-flex ga-2">
            <v-text-field v-model="form.valueField" label="ValueField" variant="outlined" density="comfortable" class="mb-2" />
            <v-text-field v-model="form.labelField" label="LabelField" variant="outlined" density="comfortable" class="mb-2" />
          </div>
          <v-switch v-model="form.enabled" :label="t('启用')" color="primary" hide-details density="compact" class="mb-2" />
          <v-textarea v-model="form.remark" :label="t('备注')" variant="outlined" rows="2" auto-grow />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="dialogVisible = false">{{ t('取消') }}</v-btn>
          <v-btn color="primary" :loading="saving" @click="save">{{ t('保存') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import cubeApi from '@/api';
import { describeError } from '@/utils/errors';
import { toast } from '@/utils/toast';
import { t } from '@/i18n';

interface LovRow {
  id: string;
  lovCode: string;
  name?: string;
  type?: string;
  valueField?: string;
  labelField?: string;
  source?: string;
  enabled?: boolean;
  remark?: string;
}

const rows = ref<LovRow[]>([]);
const total = ref(0);
const pageIndex = ref(1);
const pageSize = 20;
const keyword = ref('');
const typeFilter = ref('');
const loading = ref(false);
const error = ref('');
const selected = ref<string[]>([]);

const dialogVisible = ref(false);
const dialogError = ref('');
const editing = ref(false);
const saving = ref(false);
const form = reactive({
  lovCode: '',
  name: '',
  type: 'ENUM',
  valueField: 'id',
  labelField: 'name',
  enabled: true,
  remark: '',
});

const typeOptions = [
  { value: '', label: t('全部') },
  { value: 'ENUM', label: 'ENUM' },
  { value: 'LIST', label: 'LIST' },
];

const headers = computed(() => [
  { title: 'LovCode', key: 'lovCode', sortable: false },
  { title: t('名称'), key: 'name', sortable: false },
  { title: t('类型'), key: 'type', width: 100, sortable: false },
  { title: 'ValueField', key: 'valueField', width: 120, sortable: false },
  { title: t('启用'), key: 'enabled', width: 90, sortable: false },
  { title: t('操作'), key: 'actions', width: 160, align: 'end' as const, sortable: false },
]);

const totalPages = computed(() => Math.ceil(total.value / pageSize) || 1);

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const res = await cubeApi.client.get('/Admin/Lov', {
      params: { pageIndex: pageIndex.value, pageSize, Q: keyword.value.trim() || undefined, type: typeFilter.value || undefined },
    });
    const body = res.data as {
      code?: number;
      message?: string;
      data?: LovRow[];
      page?: { totalCount?: number };
    };
    if (typeof body?.code === 'number' && body.code !== 0) throw new Error(body.message || t('加载失败'));
    rows.value = Array.isArray(body?.data) ? body.data : [];
    total.value = Number(body?.page?.totalCount ?? rows.value.length) || rows.value.length;
    selected.value = [];
  } catch (ex) {
    const info = describeError(ex, t('加载失败'));
    error.value = info.status === 403 ? t('无权访问该资源') : info.detail;
    rows.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
}

function reload() {
  pageIndex.value = 1;
  void load();
}

function openCreate() {
  editing.value = false;
  dialogError.value = '';
  Object.assign(form, {
    lovCode: 'Enum.',
    name: '',
    type: 'ENUM',
    valueField: 'id',
    labelField: 'name',
    enabled: true,
    remark: '',
  });
  dialogVisible.value = true;
}

function openEdit(row: LovRow) {
  editing.value = true;
  dialogError.value = '';
  Object.assign(form, {
    lovCode: row.lovCode || row.id,
    name: row.name ?? '',
    type: row.type ?? 'ENUM',
    valueField: row.valueField ?? 'id',
    labelField: row.labelField ?? 'name',
    enabled: row.enabled !== false,
    remark: row.remark ?? '',
  });
  dialogVisible.value = true;
}

async function save() {
  saving.value = true;
  dialogError.value = '';
  try {
    const payload = { ...form };
    const res = editing.value
      ? await cubeApi.client.put(`/Admin/Lov/${encodeURIComponent(form.lovCode)}`, payload)
      : await cubeApi.client.post('/Admin/Lov', payload);
    const body = res.data as { code?: number; message?: string };
    if (typeof body?.code === 'number' && body.code !== 0) throw new Error(body.message || t('保存失败'));
    toast.success(t('保存成功'));
    dialogVisible.value = false;
    await load();
  } catch (ex) {
    dialogError.value = describeError(ex, t('保存失败')).detail;
  } finally {
    saving.value = false;
  }
}

async function remove(row: LovRow) {
  try {
    const res = await cubeApi.client.delete(`/Admin/Lov/${encodeURIComponent(row.lovCode || row.id)}`);
    const body = res.data as { code?: number; message?: string };
    if (typeof body?.code === 'number' && body.code !== 0) throw new Error(body.message || t('删除失败'));
    toast.success(t('删除成功'));
    await load();
  } catch (ex) {
    toast.error(describeError(ex, t('删除失败')).detail);
  }
}

async function removeSelected() {
  if (!selected.value.length) return;
  try {
    const res = await cubeApi.client.delete('/Admin/Lov', { params: { ids: selected.value } });
    const body = res.data as { code?: number; message?: string };
    if (typeof body?.code === 'number' && body.code !== 0) throw new Error(body.message || t('删除失败'));
    toast.success(t('删除成功'));
    await load();
  } catch (ex) {
    toast.error(describeError(ex, t('删除失败')).detail);
  }
}

onMounted(load);
</script>

<style scoped>
.lov-filter {
  min-width: 220px;
  max-width: 320px;
  flex: 1 1 220px;
}
.lov-type {
  max-width: 160px;
}
</style>
