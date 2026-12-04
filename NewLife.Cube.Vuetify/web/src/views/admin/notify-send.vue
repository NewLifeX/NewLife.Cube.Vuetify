<template>
  <div class="cube-page">
    <v-card class="cube-card">
      <v-card-title class="d-flex align-center ga-3">
        <v-icon icon="mdi-send-outline" />
        <span class="cube-card-title">{{ t('通知发送') }}</span>
      </v-card-title>
      <v-divider />
      <v-card-text>
        <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mb-3">{{ error }}</v-alert>

        <v-row density="compact">
          <v-col cols="12" sm="8">
            <v-text-field v-model="form.title" :label="t('标题')" variant="outlined" density="comfortable" hide-details />
          </v-col>
          <v-col cols="12" sm="4">
            <v-select v-model="form.category" :items="categories" item-title="label" item-value="value" :label="t('分类')" variant="outlined" density="comfortable" hide-details />
          </v-col>
          <v-col cols="12">
            <v-textarea v-model="form.content" :label="t('内容')" variant="outlined" rows="3" auto-grow />
          </v-col>
          <v-col cols="12" sm="6">
            <v-select v-model="form.channels" :items="channelOptions" item-title="label" item-value="value" :label="t('渠道')" variant="outlined" density="comfortable" hide-details multiple chips />
          </v-col>
          <v-col cols="12" sm="6">
            <v-select v-model="form.level" :items="levels" item-title="label" item-value="value" :label="t('级别')" variant="outlined" density="comfortable" hide-details />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field v-model="form.link" :label="t('跳转地址')" placeholder="/notify" variant="outlined" density="comfortable" hide-details />
          </v-col>
          <v-col cols="12" sm="6">
            <v-select v-model="scope" :items="scopes" item-title="label" item-value="value" :label="t('发送范围')" variant="outlined" density="comfortable" hide-details />
          </v-col>
          <v-col v-if="scope === 'user'" cols="12">
            <v-text-field v-model="userIdsText" :label="t('收件人用户编号')" placeholder="1,2,3" variant="outlined" density="comfortable" hide-details />
          </v-col>
        </v-row>

        <div class="d-flex justify-end mt-4">
          <v-btn color="primary" prepend-icon="mdi-send" :loading="sending" @click="send">{{ t('发送') }}</v-btn>
        </div>

        <v-divider class="my-4" />
        <div class="d-flex align-center ga-3 mb-2">
          <span class="font-weight-medium">{{ t('发送记录') }}</span>
          <v-spacer />
          <v-btn variant="text" prepend-icon="mdi-refresh" :loading="recordsLoading" @click="loadRecords">{{ t('刷新') }}</v-btn>
        </div>
        <v-data-table :headers="recordHeaders" :items="records" :loading="recordsLoading" item-value="id" hide-default-footer class="cube-scroll">
          <template #item.createTime="{ item }">
            <span class="cube-tabular">{{ formatDateTime(item.createTime, true) }}</span>
          </template>
          <template #no-data>
            <v-empty-state icon="mdi-history" :title="t('暂无数据')" />
          </template>
        </v-data-table>
      </v-card-text>
    </v-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import cubeApi from '@/api';
import { describeError } from '@/utils/errors';
import { formatDateTime } from '@/utils/format';
import { toast } from '@/utils/toast';
import { t } from '@/i18n';

/** 通知分类（对齐后端默认分类） */
const categories = [
  { value: 'System', label: t('系统消息') },
  { value: 'Business', label: t('业务提醒') },
  { value: 'Security', label: t('安全告警') },
  { value: 'Task', label: t('任务提醒') },
  { value: 'Marketing', label: t('营销消息') },
];

const levels = [
  { value: 'Info', label: 'Info' },
  { value: 'Success', label: 'Success' },
  { value: 'Warning', label: 'Warning' },
  { value: 'Error', label: 'Error' },
];

const channelOptions = [
  { value: 'InApp', label: t('站内通知') },
  { value: 'Mail', label: t('邮件通知') },
  { value: 'Sms', label: t('短信通知') },
  { value: 'AppPush', label: t('移动推送') },
];

const scopes = [
  { value: 'user', label: t('指定用户') },
  { value: 'admins', label: t('系统管理员') },
  { value: 'all', label: t('全部用户') },
];

const form = reactive({
  title: '',
  content: '',
  category: 'Business',
  level: 'Info',
  channels: ['InApp'] as string[],
  link: '',
});

const scope = ref<'user' | 'admins' | 'all'>('user');
const userIdsText = ref('');
const sending = ref(false);
const error = ref('');

const records = ref<Array<Record<string, unknown>>>([]);
const recordsLoading = ref(false);

const recordHeaders = computed(() => [
  { title: t('标题'), key: 'title', sortable: false },
  { title: t('渠道'), key: 'channel', width: 120, sortable: false },
  { title: t('分类'), key: 'category', width: 120, sortable: false },
  { title: t('时间'), key: 'createTime', width: 180, sortable: false },
]);

async function send() {
  if (!form.title.trim()) {
    toast.warning(t('不能为空', { field: t('标题') }));
    return;
  }
  sending.value = true;
  error.value = '';
  try {
    const payload: Record<string, unknown> = {
      title: form.title.trim(),
      content: form.content,
      category: form.category,
      level: form.level,
      channels: form.channels.length ? form.channels : ['InApp'],
      link: form.link || undefined,
      all: scope.value === 'all',
      toAdmins: scope.value === 'admins',
      userIds:
        scope.value === 'user'
          ? userIdsText.value
              .split(',')
              .map((item) => Number(item.trim()))
              .filter((item) => Number.isFinite(item) && item > 0)
          : undefined,
    };
    const res = await cubeApi.client.post('/Admin/NotificationSend/Send', payload);
    const body = res.data as { code?: number; message?: string };
    if (typeof body?.code === 'number' && body.code !== 0) throw new Error(body.message || t('发送失败'));
    toast.success(t('发送成功'));
    form.title = '';
    form.content = '';
    await loadRecords();
  } catch (ex) {
    const info = describeError(ex, t('发送失败'));
    error.value = info.status === 403 ? t('无权访问该资源') : info.detail;
    toast.error(error.value);
  } finally {
    sending.value = false;
  }
}

async function loadRecords() {
  recordsLoading.value = true;
  try {
    const res = await cubeApi.client.get('/Admin/NotificationSend/Records', { params: { pageIndex: 1, pageSize: 20 } });
    const body = res.data as { code?: number; data?: unknown };
    const data = body?.data;
    if (Array.isArray(data)) records.value = data as Array<Record<string, unknown>>;
    else if (data && Array.isArray((data as { items?: unknown[] }).items)) {
      records.value = (data as { items: Array<Record<string, unknown>> }).items;
    } else records.value = [];
  } catch {
    records.value = [];
  } finally {
    recordsLoading.value = false;
  }
}

onMounted(loadRecords);
</script>
