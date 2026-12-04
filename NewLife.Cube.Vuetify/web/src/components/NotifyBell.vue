<template>
  <v-menu v-model="open" location="bottom end" :close-on-content-click="false" max-width="380">
    <template #activator="{ props: menuProps }">
      <v-btn v-bind="menuProps" icon variant="text" :title="t('通知')" :aria-label="t('通知')" @click="onOpen">
        <v-badge :content="count > 99 ? '99+' : count" :model-value="count > 0" color="error" offset-x="-2" offset-y="-2">
          <v-icon icon="mdi-bell-outline" />
        </v-badge>
      </v-btn>
    </template>

    <v-card class="notify-bell" min-width="320">
      <v-card-title class="d-flex align-center py-2 text-body-large">
        <span>{{ t('通知') }}</span>
        <v-chip size="x-small" class="ms-2" variant="tonal" :color="statusColor">{{ statusText }}</v-chip>
        <v-spacer />
        <v-btn size="small" variant="text" color="primary" :disabled="!count" @click="markAllRead">{{ t('全部已读') }}</v-btn>
      </v-card-title>
      <v-divider />
      <v-progress-linear v-if="loading && !items.length" indeterminate height="2" />
      <v-list v-if="items.length" density="compact" class="notify-bell__list">
        <v-list-item v-for="item in items" :key="item.id" class="notify-bell__item" @click="openItem(item)">
          <template #prepend>
            <v-icon :icon="levelIcon(item)" :color="levelColor(item)" size="18" />
          </template>
          <v-list-item-title class="text-body-medium font-weight-medium d-flex align-center">
            <span class="notify-bell__dot" />
            <span class="text-truncate">{{ item.title || t('通知') }}</span>
          </v-list-item-title>
          <v-list-item-subtitle v-if="item.content" class="text-truncate">{{ item.content }}</v-list-item-subtitle>
          <template #append>
            <span class="cube-caption">{{ shortTime(item.createTime) }}</span>
          </template>
        </v-list-item>
      </v-list>
      <v-empty-state v-else-if="!loading" icon="mdi-bell-off-outline" :title="t('暂无通知')" />
      <v-divider />
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" color="primary" @click="viewAll">{{ t('查看全部') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-menu>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { getServiceBaseUrl } from '@newlifex/cube';
import cubeApi from '@/api';
import { notifyApi, type NotifyItem } from '@/api/notify';
import { createNotifyStream, type NotifyStreamController, type NotifyStreamStatus } from '@/utils/notifyStream';
import { isInternalUrl } from '@/utils/errors';
import { formatDateTime } from '@/utils/format';
import { t } from '@/i18n';

const router = useRouter();
const count = ref(0);
const items = ref<NotifyItem[]>([]);
const loading = ref(false);
const open = ref(false);
const status = ref<NotifyStreamStatus>('off');
let stream: NotifyStreamController | null = null;
let loaded = false;

const statusText = computed(() => {
  if (status.value === 'live') return t('实时通道：已连接');
  if (status.value === 'connecting') return t('实时通道：连接中');
  if (status.value === 'polling') return t('实时通道：轮询兜底');
  return t('实时通道：未启用');
});
const statusColor = computed(() => (status.value === 'live' ? 'success' : status.value === 'off' ? 'default' : 'warning'));

/** SSE 地址：同源服务路由，票据放查询串（令牌不放 URL） */
function streamUrl(ticket: string, lastId: number): string {
  const base = getServiceBaseUrl(cubeApi.client.defaults.baseURL ?? '');
  return `${base}/Notify/Stream?ticket=${encodeURIComponent(ticket)}&lastId=${lastId}`;
}

async function load() {
  loading.value = true;
  try {
    const [countRes, recentRes] = await Promise.all([
      notifyApi.count().catch(() => null),
      notifyApi.recent(8).catch(() => null),
    ]);
    if (typeof countRes?.data?.count === 'number') count.value = countRes.data.count;
    items.value = Array.isArray(recentRes?.data) ? recentRes.data : [];
    loaded = true;
  } catch {
    // 端点不可用时静默降级为「暂无通知」，不打扰用户
    items.value = [];
  } finally {
    loading.value = false;
  }
}

function onOpen() {
  open.value = true;
  void load();
}

async function markAllRead() {
  try {
    await notifyApi.readAll();
    count.value = 0;
    items.value = [];
  } catch {
    /* 静默 */
  }
}

async function openItem(item: NotifyItem) {
  if (item.read !== true) {
    try {
      await notifyApi.read({ id: item.id, bizId: item.bizId, channel: 'InApp' });
      count.value = Math.max(0, count.value - 1);
    } catch {
      /* 标记失败不阻断跳转 */
    }
  }
  open.value = false;
  if (isInternalUrl(item.link)) void router.push(item.link!);
}

function viewAll() {
  open.value = false;
  void router.push('/notify');
}

async function refreshRecent() {
  if (!open.value) return;
  await load();
}

function levelIcon(item: NotifyItem): string {
  const level = (item.level ?? '').toLowerCase();
  if (level === 'error') return 'mdi-alert-circle-outline';
  if (level === 'warning') return 'mdi-alert-outline';
  if ((item.category ?? '').toLowerCase() === 'security') return 'mdi-shield-alert-outline';
  return 'mdi-information-outline';
}

function levelColor(item: NotifyItem): string {
  const level = (item.level ?? '').toLowerCase();
  if (level === 'error') return 'error';
  if (level === 'warning') return 'warning';
  return 'info';
}

function shortTime(value?: string): string {
  if (!value) return '';
  const text = formatDateTime(value, true);
  return text.length >= 16 ? text.slice(5, 16) : text;
}

onMounted(() => {
  stream = createNotifyStream(
    {
      requestTicket: async () => {
        try {
          const res = await notifyApi.streamTicket();
          return res.data?.ticket ?? null;
        } catch {
          return null;
        }
      },
      buildUrl: streamUrl,
      pollCount: async () => {
        try {
          const res = await notifyApi.count();
          return typeof res.data?.count === 'number' ? res.data.count : null;
        } catch {
          return null;
        }
      },
    },
    {
      onStatus: (next) => (status.value = next),
      onCount: (next) => {
        count.value = next;
        if (!loaded) void load();
      },
      onNotification: () => void refreshRecent(),
    },
  );
  stream.start();
  void load();
});

onBeforeUnmount(() => {
  stream?.stop();
  stream = null;
});
</script>

<style scoped>
.notify-bell__list {
  max-height: 340px;
  overflow-y: auto;
}
.notify-bell__item {
  cursor: pointer;
}
.notify-bell__dot {
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--cube-primary, #1867c0);
  margin-inline-end: var(--cube-sp-2);
  flex: 0 0 auto;
}
</style>
