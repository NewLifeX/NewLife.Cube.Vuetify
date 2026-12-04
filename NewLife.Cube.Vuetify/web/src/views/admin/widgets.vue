<template>
  <div class="cube-page">
    <v-card class="cube-card">
      <v-card-title class="d-flex flex-wrap align-center ga-3">
        <v-icon icon="mdi-view-dashboard-outline" />
        <span class="cube-card-title">{{ t('工作台部件') }}</span>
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

        <v-data-table :headers="headers" :items="widgets" :loading="loading" item-value="Name" hide-default-footer class="cube-scroll">
          <template #item.Name="{ item }">
            <div class="d-flex align-center ga-2">
              <v-icon :icon="item.Icon || 'mdi-widgets-outline'" size="18" />
              <span class="cube-mono">{{ item.Name }}</span>
            </div>
          </template>
          <template #item.Enable="{ item }">
            <v-switch
              :model-value="item.Enable !== false"
              color="primary"
              density="compact"
              hide-details
              :loading="busy === item.Name"
              @update:model-value="(v: any) => toggle(item, !!v)"
            />
          </template>
          <template #item.AdminOnly="{ item }">
            <v-chip size="small" variant="tonal" :color="item.AdminOnly ? 'warning' : 'default'">
              {{ item.AdminOnly ? t('是') : t('否') }}
            </v-chip>
          </template>
          <template #no-data>
            <v-empty-state icon="mdi-widgets-outline" :title="t('暂无数据')" />
          </template>
        </v-data-table>
      </v-card-text>
    </v-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import cubeApi from '@/api';
import { describeError } from '@/utils/errors';
import { toast } from '@/utils/toast';
import { t } from '@/i18n';

interface WidgetRow {
  Name: string;
  Title?: string;
  Icon?: string;
  Cols?: number;
  Category?: string;
  Permission?: string;
  AdminOnly?: boolean;
  Sort?: number;
  Enable?: boolean;
}

const widgets = ref<WidgetRow[]>([]);
const loading = ref(false);
const error = ref('');
const busy = ref('');

const headers = computed(() => [
  { title: t('名称'), key: 'Name', sortable: false },
  { title: t('标题'), key: 'Title', sortable: false },
  { title: t('分类'), key: 'Category', width: 140, sortable: false },
  { title: t('仅管理员'), key: 'AdminOnly', width: 110, align: 'center' as const, sortable: false },
  { title: t('启用'), key: 'Enable', width: 100, align: 'center' as const, sortable: false },
]);

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const res = await cubeApi.client.get('/Admin/Widget');
    const body = res.data as { code?: number; message?: string; data?: { widgets?: WidgetRow[] } };
    if (typeof body?.code === 'number' && body.code !== 0) throw new Error(body.message || t('加载失败'));
    widgets.value = body?.data?.widgets ?? [];
  } catch (ex) {
    const info = describeError(ex, t('加载失败'));
    error.value = info.status === 403 ? t('无权访问该资源') : info.detail;
    widgets.value = [];
  } finally {
    loading.value = false;
  }
}

async function toggle(row: WidgetRow, enable: boolean) {
  busy.value = row.Name;
  try {
    const res = await cubeApi.client.post('/Admin/Widget/Enable', new URLSearchParams({ name: row.Name, enable: String(enable) }));
    const body = res.data as { code?: number; message?: string };
    if (typeof body?.code === 'number' && body.code !== 0) throw new Error(body.message || t('操作失败'));
    row.Enable = enable;
    toast.success(t('操作成功'));
  } catch (ex) {
    toast.error(describeError(ex, t('操作失败')).detail);
  } finally {
    busy.value = '';
  }
}

onMounted(load);
</script>
