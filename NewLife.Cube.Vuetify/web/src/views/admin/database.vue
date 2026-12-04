<template>
  <div class="cube-page">
    <v-card class="cube-card">
      <v-card-title class="d-flex flex-wrap align-center ga-3">
        <v-icon icon="mdi-database" />
        <span class="cube-card-title">{{ t('数据库连接') }}</span>
        <v-spacer />
        <v-btn variant="outlined" prepend-icon="mdi-refresh" :loading="loading" @click="load">{{ t('刷新') }}</v-btn>
      </v-card-title>
      <v-divider />
      <v-card-text>
        <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mb-3">
          {{ error }}
          <template #append>
            <v-btn size="small" variant="text" @click="load">{{ t('重试') }}</v-btn>
          </template>
        </v-alert>

        <v-data-table :headers="headers" :items="rows" :loading="loading" item-value="name" hide-default-footer class="cube-scroll">
          <template #item.name="{ item }">
            <span class="cube-mono font-weight-medium">{{ item.name }}</span>
          </template>
          <template #item.connStr="{ item }">
            <span class="cube-mono text-truncate d-inline-block" style="max-width: 320px" :title="item.connStr">{{ item.connStr }}</span>
          </template>
          <template #item.tables="{ item }">
            <v-chip size="small" variant="tonal" @click="openDetail(item, 'tables')">{{ item.tables ?? 0 }}</v-chip>
          </template>
          <template #item.entities="{ item }">
            <v-chip size="small" variant="tonal" @click="openDetail(item, 'entities')">{{ item.entities ?? 0 }}</v-chip>
          </template>
          <template #item.actions="{ item }">
            <div class="d-flex justify-end">
              <v-btn size="small" variant="text" @click="openDetail(item, 'tables')">{{ t('表') }}</v-btn>
              <v-btn size="small" variant="text" @click="openDetail(item, 'entities')">{{ t('实体') }}</v-btn>
              <v-btn size="small" variant="text" color="warning" @click="compact(item)">{{ t('压缩数据库') }}</v-btn>
            </div>
          </template>
          <template #no-data>
            <v-empty-state icon="mdi-database-off-outline" :title="t('暂无数据')" />
          </template>
        </v-data-table>
      </v-card-text>
    </v-card>

    <v-dialog v-model="detailVisible" max-width="720" scrollable>
      <v-card>
        <v-card-title>{{ detailTitle }}</v-card-title>
        <v-card-text>
          <v-progress-linear v-if="detailLoading" indeterminate height="2" class="mb-2" />
          <pre class="detail-pre cube-scroll">{{ detailText }}</pre>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="detailVisible = false">{{ t('关闭') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import cubeApi from '@/api';
import { describeError } from '@/utils/errors';
import { toast } from '@/utils/toast';
import { t } from '@/i18n';

interface DbRow {
  name: string;
  connStr?: string;
  type?: string;
  driver?: string;
  driverVersion?: string;
  version?: string;
  tables?: number;
  entities?: number;
  backups?: number;
}

const rows = ref<DbRow[]>([]);
const loading = ref(false);
const error = ref('');

const detailVisible = ref(false);
const detailLoading = ref(false);
const detailTitle = ref('');
const detailText = ref('');

const headers = computed(() => [
  { title: t('名称'), key: 'name', sortable: false },
  { title: t('数据库类型'), key: 'type', width: 120, sortable: false },
  { title: t('驱动版本'), key: 'driverVersion', width: 120, sortable: false },
  { title: t('连接串'), key: 'connStr', sortable: false },
  { title: t('表数量'), key: 'tables', width: 100, align: 'center' as const, sortable: false },
  { title: t('实体数量'), key: 'entities', width: 100, align: 'center' as const, sortable: false },
  { title: t('操作'), key: 'actions', width: 240, align: 'end' as const, sortable: false },
]);

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const res = await cubeApi.client.get('/Admin/Db');
    const body = res.data as { code?: number; message?: string; data?: DbRow[] };
    if (typeof body?.code === 'number' && body.code !== 0) throw new Error(body.message || t('加载失败'));
    rows.value = Array.isArray(body?.data) ? body.data : [];
  } catch (ex) {
    const info = describeError(ex, t('加载失败'));
    error.value = info.status === 403 ? t('无权访问该资源') : info.detail;
    rows.value = [];
  } finally {
    loading.value = false;
  }
}

async function openDetail(row: DbRow, kind: 'tables' | 'entities') {
  detailVisible.value = true;
  detailLoading.value = true;
  detailTitle.value = `${row.name} · ${kind === 'tables' ? t('表数量') : t('实体数量')}`;
  detailText.value = '';
  try {
    const res = await cubeApi.client.get(`/Admin/Db/${kind}`, { params: { name: row.name } });
    const body = res.data as { code?: number; message?: string; data?: unknown };
    const data = body?.data ?? body;
    detailText.value = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  } catch (ex) {
    detailText.value = describeError(ex, t('加载失败')).detail;
  } finally {
    detailLoading.value = false;
  }
}

async function compact(row: DbRow) {
  try {
    const res = await cubeApi.client.post('/Admin/Db/compact', new URLSearchParams({ name: row.name }));
    const body = res.data as { code?: number; message?: string; data?: unknown };
    if (typeof body?.code === 'number' && body.code !== 0) throw new Error(body.message || t('操作失败'));
    toast.success(t('操作成功'));
  } catch (ex) {
    toast.error(describeError(ex, t('操作失败')).detail);
  }
}

onMounted(load);
</script>

<style scoped>
.detail-pre {
  max-height: 52vh;
  overflow: auto;
  font-family: var(--cube-font-mono, monospace);
  font-size: var(--cube-fs-table);
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
