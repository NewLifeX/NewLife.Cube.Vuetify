<template>
  <div class="cube-page notify-page">
    <header class="notify-head">
      <div class="notify-head__main">
        <v-icon icon="mdi-bell-ring-outline" size="26" color="primary" />
        <div class="notify-head__text">
          <h1 class="cube-page-title">{{ t('通知中心') }}</h1>
          <p class="cube-caption">{{ t('共 {count} 条', { count: total }) }} · {{ t('未读') }} {{ unread }}</p>
        </div>
        <v-chip size="small" variant="tonal" :color="statusColor">{{ statusText }}</v-chip>
      </div>
      <div class="notify-head__actions">
        <v-btn variant="tonal" prepend-icon="mdi-check-all" :disabled="!unread" @click="readAll">{{ t('全部已读') }}</v-btn>
        <v-btn variant="outlined" prepend-icon="mdi-bell-cog-outline" @click="openPreferences()">{{ t('通知偏好') }}</v-btn>
        <v-btn variant="outlined" prepend-icon="mdi-refresh" :loading="loading" @click="refreshAll">{{ t('刷新') }}</v-btn>
      </div>
    </header>

    <div class="notify-grid" :class="{ 'is-mobile-detail': isNarrow && !!selectedItem }">
      <aside class="notify-pane notify-cats">
        <div class="notify-pane__hd">{{ t('通知分类') }}</div>
        <nav class="notify-cat-list" :aria-label="t('通知分类')">
          <button
            v-for="cat in categories"
            :key="cat.value || 'all'"
            type="button"
            class="notify-cat"
            :class="{ 'is-active': category === cat.value }"
            @click="selectCategory(cat.value)"
          >
            <v-icon :icon="cat.icon" size="18" />
            <span class="notify-cat__label">{{ cat.label }}</span>
            <span class="notify-cat__count" :class="{ 'is-zero': !cat.unread }">{{ cat.unread > 99 ? '99+' : cat.unread }}</span>
          </button>
        </nav>
        <v-divider class="my-3" />
        <div class="notify-cats__footer">
          <v-btn variant="text" block prepend-icon="mdi-bell-cog-outline" @click="openPreferences()">{{ t('通知偏好') }}</v-btn>
          <v-btn variant="text" block prepend-icon="mdi-cellphone-link" @click="openPreferences('device')">{{ t('移动设备') }}</v-btn>
        </div>
      </aside>

      <section class="notify-pane notify-list-pane">
        <div class="notify-list-hd">
          <div class="notify-list-hd__top">
            <div>
              <div class="notify-list-hd__title">{{ currentCategoryLabel }}</div>
              <div class="cube-caption">{{ t('共 {count} 条', { count: total }) }}</div>
            </div>
            <v-spacer />
            <v-btn variant="text" size="small" :loading="loading" @click="refreshAll">
              <v-icon icon="mdi-refresh" start />
              {{ t('刷新') }}
            </v-btn>
          </div>

          <div class="notify-filters">
            <div class="notify-filters__row">
              <v-text-field
                v-model="keyword"
                :label="t('关键字')"
                :placeholder="t('请输入关键字')"
                prepend-inner-icon="mdi-magnify"
                variant="outlined"
                density="compact"
                hide-details
                clearable
                class="notify-filter__key"
                @keydown.enter.prevent="reload"
              />
              <v-btn-toggle v-model="readFilter" mandatory density="compact" variant="outlined" divided class="notify-filter__read">
                <v-btn value="all" size="small">{{ t('全部') }}</v-btn>
                <v-btn value="unread" size="small">{{ t('未读') }}</v-btn>
                <v-btn value="read" size="small">{{ t('已读') }}</v-btn>
              </v-btn-toggle>
            </div>
            <div class="notify-filters__row">
              <v-text-field
                v-model="startDate"
                type="date"
                :label="t('开始')"
                variant="outlined"
                density="compact"
                hide-details
                class="notify-filter__date"
              />
              <v-text-field
                v-model="endDate"
                type="date"
                :label="t('结束')"
                variant="outlined"
                density="compact"
                hide-details
                class="notify-filter__date"
              />
              <div class="notify-filter__actions">
                <v-btn color="primary" variant="flat" size="small" prepend-icon="mdi-magnify" @click="reload">{{ t('搜索') }}</v-btn>
                <v-btn variant="text" size="small" @click="resetFilters">{{ t('重置') }}</v-btn>
              </div>
            </div>
          </div>

          <div class="notify-selectbar">
            <label class="notify-check">
              <input
                type="checkbox"
                :checked="allSelected"
                :indeterminate.prop="someSelected"
                :disabled="!items.length"
                @change="toggleSelectAll"
              />
              <span>{{ t('全选') }}</span>
            </label>
            <template v-if="selected.length">
              <span class="cube-caption">{{ t('已选择 {count} 项', { count: selected.length }) }}</span>
              <v-btn size="small" variant="text" prepend-icon="mdi-check" @click="markSelectedRead">{{ t('标为已读') }}</v-btn>
              <v-btn size="small" color="error" variant="text" prepend-icon="mdi-delete" @click="removeItems(selectedItems)">
                {{ t('批量删除') }}
              </v-btn>
              <v-btn size="small" variant="text" @click="selected = []">{{ t('取消选择') }}</v-btn>
            </template>
          </div>
        </div>

        <v-progress-linear v-if="loading" indeterminate height="2" color="primary" />

        <v-alert v-if="error" type="error" variant="tonal" density="compact" class="ma-3">
          {{ error }}
          <template #append>
            <v-btn size="small" variant="text" @click="load">{{ t('重试') }}</v-btn>
          </template>
        </v-alert>

        <div class="notify-list cube-scroll">
          <template v-if="loading && !items.length">
            <v-skeleton-loader v-for="i in 5" :key="i" type="list-item-two-line" class="notify-skeleton" />
          </template>
          <v-empty-state
            v-else-if="!items.length"
            icon="mdi-bell-off-outline"
            :title="t('暂无通知')"
          />
          <article
            v-for="item in items"
            :key="item.id"
            class="notify-row"
            :class="{ 'is-unread': !item.read, 'is-active': selectedItem?.id === item.id }"
            role="button"
            tabindex="0"
            @click="selectItem(item)"
            @keydown.enter.prevent="selectItem(item)"
          >
            <div class="notify-row__check" @click.stop>
              <input
                type="checkbox"
                :checked="selected.includes(item.id)"
                @change="toggleSelected(item.id, ($event.target as HTMLInputElement).checked)"
              />
            </div>
            <span class="notify-dot" :class="{ 'is-read': item.read }" />
            <div class="notify-row__body">
              <div class="notify-row__title">
                <span class="notify-row__title-text">{{ item.title || t('通知') }}</span>
                <v-chip v-if="item.handled" size="x-small" color="success" variant="tonal">{{ t('已处理') }}</v-chip>
                <v-chip v-if="item.shared" size="x-small" variant="tonal">{{ t('团队共享') }}</v-chip>
              </div>
              <div v-if="item.content" class="notify-row__desc">{{ item.content }}</div>
              <div class="notify-row__meta">
                <span class="notify-row__cat">{{ categoryMeta(item.category).label }}</span>
                <span class="cube-tabular">{{ formatDateTime(item.createTime, true) }}</span>
              </div>
            </div>
          </article>
        </div>

        <div v-if="total > 0" class="notify-list-ft">
          <span class="cube-caption">{{ t('共 {count} 条', { count: total }) }}</span>
          <v-select
            v-model="pageSize"
            :items="[10, 20, 50, 100]"
            density="compact"
            variant="outlined"
            hide-details
            class="notify-page-size"
            @update:model-value="onPageSize"
          />
          <v-pagination v-model="pageIndex" :length="totalPages" density="compact" :total-visible="5" @update:model-value="load" />
        </div>
      </section>

      <aside class="notify-pane notify-detail-pane">
        <div class="notify-detail-hd">
          <v-btn v-if="isNarrow" variant="text" size="small" @click="selectedItem = null">
            <v-icon icon="mdi-arrow-left" start />
            {{ t('返回') }}
          </v-btn>
          <span class="notify-detail-hd__title">{{ t('消息详情') }}</span>
          <v-spacer />
          <v-btn variant="text" size="small" :disabled="!selectedItem" :loading="detailLoading" @click="reloadDetail">
            <v-icon icon="mdi-refresh" />
          </v-btn>
        </div>
        <v-divider />

        <div v-if="!selectedItem" class="notify-detail-empty">
          <v-empty-state icon="mdi-email-open-outline" :title="t('选择一条消息查看详情')" />
        </div>
        <template v-else>
          <div class="notify-detail-body cube-scroll">
            <v-progress-linear v-if="detailLoading" indeterminate height="2" color="primary" class="mb-3" />
            <v-alert v-if="detailError" type="error" variant="tonal" density="compact" class="mb-3">
              {{ detailError }}
              <template #append>
                <v-btn size="small" variant="text" @click="reloadDetail">{{ t('重试') }}</v-btn>
              </template>
            </v-alert>
            <h2 class="notify-detail-title">{{ selectedItem.title || t('通知') }}</h2>
            <div class="notify-detail-meta">
              <v-chip size="small" variant="tonal" :color="categoryMeta(selectedItem.category).color">
                {{ categoryMeta(selectedItem.category).label }}
              </v-chip>
              <v-chip v-if="selectedItem.level" size="small" variant="tonal" :color="levelColor(selectedItem.level)">
                {{ selectedItem.level }}
              </v-chip>
              <v-chip v-if="selectedItem.handled" size="small" color="success" variant="tonal">{{ t('已处理') }}</v-chip>
              <v-chip v-if="selectedItem.shared" size="small" variant="tonal">{{ t('团队共享') }}</v-chip>
              <span class="cube-caption cube-tabular">{{ formatDateTime(selectedItem.createTime, true) }}</span>
            </div>
            <v-divider class="my-4" />
            <div v-if="renderedContent" class="notify-md" v-html="renderedContent" />
            <div v-else class="notify-detail-empty-text cube-caption">{{ t('（无正文）') }}</div>
            <dl v-if="selectedItem.bizId || (selectedItem.handled && selectedItem.handledTime)" class="notify-detail-kv">
              <template v-if="selectedItem.bizId">
                <dt>{{ t('业务编号') }}</dt>
                <dd class="cube-mono">{{ selectedItem.bizId }}</dd>
              </template>
              <template v-if="selectedItem.handled && selectedItem.handledTime">
                <dt>{{ t('处理时间') }}</dt>
                <dd>{{ formatDateTime(selectedItem.handledTime, true) }}</dd>
              </template>
            </dl>
          </div>
          <v-divider />
          <div class="notify-detail-actions">
            <v-btn v-if="!selectedItem.read" size="small" color="primary" variant="tonal" prepend-icon="mdi-check" @click="markRead(selectedItem)">
              {{ t('标为已读') }}
            </v-btn>
            <v-btn v-if="selectedItem.link" size="small" variant="tonal" prepend-icon="mdi-open-in-new" @click="goto(selectedItem)">
              {{ t('查看') }}
            </v-btn>
            <v-btn v-if="canHandle(selectedItem)" size="small" variant="tonal" prepend-icon="mdi-check-decagram-outline" @click="handleItem(selectedItem)">
              {{ t('处理') }}
            </v-btn>
            <v-btn size="small" color="error" variant="text" prepend-icon="mdi-delete" @click="removeItems([selectedItem!])">
              {{ t('删除') }}
            </v-btn>
          </div>
        </template>
        <v-divider />
        <div class="notify-detail-ft">
          <v-btn variant="text" size="small" prepend-icon="mdi-bell-cog-outline" @click="openPreferences()">{{ t('通知偏好') }}</v-btn>
          <v-btn variant="text" size="small" prepend-icon="mdi-cellphone-link" @click="openPreferences('device')">{{ t('移动设备') }}</v-btn>
        </div>
      </aside>
    </div>

    <!-- 通知偏好 / 设备管理 -->
    <v-dialog v-model="prefVisible" max-width="680" scrollable>
      <v-card>
        <v-card-title>{{ t('通知偏好') }}</v-card-title>
        <v-card-text>
          <v-btn-toggle v-model="prefSection" mandatory variant="outlined" density="compact" divided class="mb-4">
            <v-btn value="channels">{{ t('通知偏好') }}</v-btn>
            <v-btn value="device">{{ t('移动设备') }}</v-btn>
          </v-btn-toggle>

          <template v-if="prefSection === 'channels'">
            <v-progress-linear v-if="prefLoading" indeterminate height="2" class="mb-3" />
            <v-alert v-else-if="!prefs.length" type="info" variant="tonal" density="compact">
              {{ t('暂无可配置的通知分类') }}
            </v-alert>
            <v-table v-else density="compact">
              <thead>
                <tr>
                  <th>{{ t('分类') }}</th>
                  <th v-for="channel in NOTIFY_CHANNELS" :key="channel">{{ channelLabel(channel) }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="pref in prefs" :key="pref.category">
                  <td>{{ categoryMeta(pref.category).label }}</td>
                  <td v-for="channel in NOTIFY_CHANNELS" :key="channel">
                    <v-checkbox
                      :model-value="channelsOf(pref).includes(channel)"
                      density="compact"
                      hide-details
                      @update:model-value="(v: any) => toggleChannel(pref, channel, !!v)"
                    />
                  </td>
                </tr>
              </tbody>
            </v-table>
          </template>

          <template v-else>
            <div class="d-flex flex-wrap align-center ga-3">
              <v-icon icon="mdi-cellphone-link" />
              <div class="flex-grow-1">
                <div class="text-body-medium">{{ t('移动设备') }}</div>
                <div class="cube-caption">{{ pushToken || t('注册本机为推送设备') }}</div>
              </div>
              <v-btn variant="tonal" :loading="pushBusy" @click="registerDevice">{{ t('注册本机为推送设备') }}</v-btn>
              <v-btn variant="text" :disabled="!pushToken" :loading="pushBusy" @click="unregisterDevice">{{ t('解绑') }}</v-btn>
            </div>
          </template>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="prefVisible = false">{{ t('取消') }}</v-btn>
          <v-btn v-if="prefSection === 'channels'" color="primary" :loading="prefSaving" @click="savePreferences">{{ t('保存') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- 处理通知 -->
    <v-dialog v-model="handleVisible" max-width="460">
      <v-card>
        <v-card-title>{{ t('处理通知') }}</v-card-title>
        <v-card-text>
          <v-textarea v-model="handleResult" :label="t('请输入处理结果')" variant="outlined" rows="3" auto-grow />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="handleVisible = false">{{ t('取消') }}</v-btn>
          <v-btn color="primary" :loading="handleSaving" @click="submitHandle">{{ t('提交') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { getServiceBaseUrl } from '@newlifex/cube';
import cubeApi from '@/api';
import { NOTIFY_CATEGORIES, NOTIFY_CHANNELS, notifyApi, type NotifyItem, type NotifyPreference } from '@/api/notify';
import { createNotifyStream, type NotifyStreamController, type NotifyStreamStatus } from '@/utils/notifyStream';
import { renderAiMarkdown } from '@/utils/aiMarkdown';
import { errorMessage, isInternalUrl } from '@/utils/errors';
import { formatDateTime } from '@/utils/format';
import { toast } from '@/utils/toast';
import { t } from '@/i18n';

const router = useRouter();

const PUSH_TOKEN_KEY = 'cube.vuetify.pushToken';

const items = ref<NotifyItem[]>([]);
const total = ref(0);
const unread = ref(0);
const counts = ref<Record<string, number>>({});
const pageIndex = ref(1);
const pageSize = ref(20);
const category = ref('');
const readFilter = ref<'all' | 'read' | 'unread'>('all');
const keyword = ref('');
const startDate = ref('');
const endDate = ref('');
const loading = ref(false);
const error = ref('');
const selected = ref<number[]>([]);
const status = ref<NotifyStreamStatus>('off');

const selectedItem = ref<NotifyItem | null>(null);
const detailLoading = ref(false);
const detailError = ref('');
const isNarrow = ref(false);

const prefVisible = ref(false);
const prefSection = ref<'channels' | 'device'>('channels');
const prefLoading = ref(false);
const prefSaving = ref(false);
const prefs = ref<NotifyPreference[]>([]);
const pushToken = ref('');
const pushBusy = ref(false);

const handleVisible = ref(false);
const handleResult = ref('');
const handleSaving = ref(false);
const handleTarget = ref<NotifyItem | null>(null);

let stream: NotifyStreamController | null = null;
let media: MediaQueryList | null = null;
let detailSeq = 0;

const categories = computed(() => [
  { value: '', label: t('全部'), icon: 'mdi-bell-outline', unread: unread.value },
  ...NOTIFY_CATEGORIES.map((item) => ({
    value: item,
    label: categoryMeta(item).label,
    icon: categoryMeta(item).icon,
    unread: counts.value[item] ?? 0,
  })),
]);

const currentCategoryLabel = computed(() => categories.value.find((item) => item.value === category.value)?.label ?? t('全部'));
const totalPages = computed(() => Math.ceil(total.value / pageSize.value) || 1);
const selectedItems = computed(() => items.value.filter((item) => selected.value.includes(item.id)));
const allSelected = computed(() => items.value.length > 0 && items.value.every((item) => selected.value.includes(item.id)));
const someSelected = computed(() => selected.value.length > 0 && !allSelected.value);
const renderedContent = computed(() => renderAiMarkdown(selectedItem.value?.content ?? ''));

const statusText = computed(() => {
  if (status.value === 'live') return t('实时通道：已连接');
  if (status.value === 'connecting') return t('实时通道：连接中');
  if (status.value === 'polling') return t('实时通道：轮询兜底');
  return t('实时通道：未启用');
});
const statusColor = computed(() => (status.value === 'live' ? 'success' : status.value === 'off' ? 'default' : 'warning'));

function categoryMeta(value?: string): { label: string; color: string; icon: string } {
  switch ((value ?? '').toLowerCase()) {
    case 'system':
      return { label: t('系统消息'), color: 'primary', icon: 'mdi-cog-outline' };
    case 'business':
      return { label: t('业务提醒'), color: 'warning', icon: 'mdi-briefcase-outline' };
    case 'security':
      return { label: t('安全告警'), color: 'error', icon: 'mdi-shield-alert-outline' };
    case 'task':
      return { label: t('任务提醒'), color: 'info', icon: 'mdi-clipboard-check-outline' };
    case 'marketing':
      return { label: t('营销消息'), color: 'secondary', icon: 'mdi-bullhorn-outline' };
    default:
      return { label: value || t('其他'), color: 'default', icon: 'mdi-bell-outline' };
  }
}

function levelColor(level: string): string {
  const text = level.toLowerCase();
  if (text.includes('error') || text.includes('high')) return 'error';
  if (text.includes('warn') || text.includes('medium')) return 'warning';
  return 'info';
}

function channelLabel(channel: string): string {
  if (channel === 'InApp') return t('站内通知');
  if (channel === 'Mail') return t('邮件通知');
  if (channel === 'Sms') return t('短信通知');
  if (channel === 'AppPush') return t('移动推送');
  return channel;
}

function canHandle(item?: NotifyItem | null): boolean {
  return !!item && !item.handled && !!item.bizId;
}

function readParam(): boolean | undefined {
  if (readFilter.value === 'read') return true;
  if (readFilter.value === 'unread') return false;
  return undefined;
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const res = await notifyApi.list({
      pageIndex: pageIndex.value,
      pageSize: pageSize.value,
      category: category.value || undefined,
      read: readParam(),
      key: keyword.value.trim() || undefined,
      start: startDate.value ? `${startDate.value} 00:00:00` : undefined,
      end: endDate.value ? `${endDate.value} 23:59:59` : undefined,
    });
    if (res.code !== 0) throw new Error(res.message || t('加载通知失败'));
    items.value = res.data?.items ?? [];
    total.value = Math.max(Number(res.data?.totalCount ?? 0), (pageIndex.value - 1) * pageSize.value + items.value.length);
    selected.value = selected.value.filter((id) => items.value.some((item) => item.id === id));
    if (selectedItem.value) {
      const found = items.value.find((item) => item.id === selectedItem.value?.id);
      if (found) selectedItem.value = { ...selectedItem.value, ...found };
    }
  } catch (ex) {
    const info = errorMessage(ex, t('加载通知失败'));
    error.value = info.detail;
    items.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
}

async function loadCounts() {
  try {
    const [unreadRes, ...perCategory] = await Promise.all([
      notifyApi.count().catch(() => null),
      ...NOTIFY_CATEGORIES.map((item) => notifyApi.list({ pageIndex: 1, pageSize: 1, category: item, read: false }).catch(() => null)),
    ]);
    const next: Record<string, number> = {};
    NOTIFY_CATEGORIES.forEach((item, index) => {
      const data = perCategory[index]?.data as { totalCount?: number; items?: unknown[] } | undefined;
      next[item] = Number(data?.totalCount ?? 0) || (data?.items?.length ? data.items.length : 0);
    });
    counts.value = next;
    unread.value = unreadRes ? Number(unreadRes.data?.count ?? 0) : Object.values(next).reduce((sum, value) => sum + value, 0);
  } catch {
    /* 计数失败不影响主体列表 */
  }
}

function refreshAll() {
  void load();
  void loadCounts();
}

function reload() {
  pageIndex.value = 1;
  refreshAll();
}

function selectCategory(value: string) {
  category.value = value;
  selectedItem.value = null;
  detailError.value = '';
  reload();
}

function resetFilters() {
  keyword.value = '';
  startDate.value = '';
  endDate.value = '';
  readFilter.value = 'all';
  category.value = '';
  reload();
}

function onPageSize(size: number) {
  pageSize.value = Number(size) || 20;
  reload();
}

function toggleSelected(id: number, checked: boolean) {
  if (checked && !selected.value.includes(id)) selected.value = [...selected.value, id];
  if (!checked) selected.value = selected.value.filter((item) => item !== id);
}

function toggleSelectAll() {
  selected.value = allSelected.value ? [] : items.value.map((item) => item.id);
}

function streamUrl(ticket: string, lastId: number): string {
  const base = getServiceBaseUrl(cubeApi.client.defaults.baseURL ?? '');
  return `${base}/Notify/Stream?ticket=${encodeURIComponent(ticket)}&lastId=${lastId}`;
}

async function selectItem(item: NotifyItem) {
  selectedItem.value = item;
  detailError.value = '';
  detailLoading.value = true;
  const seq = ++detailSeq;
  try {
    const res = await notifyApi.detail(item.id);
    if (seq !== detailSeq) return;
    if (res.code !== 0) throw new Error(res.message || t('加载通知失败'));
    if (res.data) selectedItem.value = { ...item, ...res.data };
  } catch (ex) {
    if (seq === detailSeq) detailError.value = errorMessage(ex, t('加载通知失败')).detail;
  } finally {
    if (seq === detailSeq) detailLoading.value = false;
  }
}

function reloadDetail() {
  if (selectedItem.value) void selectItem(selectedItem.value);
}

async function markRead(item: NotifyItem) {
  try {
    const res = await notifyApi.read({ id: item.id, bizId: item.bizId, channel: 'InApp' });
    if (res.code !== 0) {
      toast.error(res.message || t('操作失败'));
      return;
    }
    toast.success(t('操作成功'));
    item.read = true;
    if (selectedItem.value?.id === item.id) selectedItem.value = { ...selectedItem.value, read: true };
    refreshAll();
  } catch (ex) {
    toast.error(errorMessage(ex).detail);
  }
}

async function markSelectedRead() {
  try {
    await Promise.all(selectedItems.value.map((item) => notifyApi.read({ id: item.id, bizId: item.bizId, channel: 'InApp' })));
    toast.success(t('操作成功'));
    refreshAll();
  } catch (ex) {
    toast.error(errorMessage(ex).detail);
  }
}

async function readAll() {
  try {
    const res = await notifyApi.readAll();
    if (res.code !== 0) {
      toast.error(res.message || t('操作失败'));
      return;
    }
    toast.success(t('操作成功'));
    items.value = items.value.map((item) => ({ ...item, read: true }));
    if (selectedItem.value) selectedItem.value = { ...selectedItem.value, read: true };
    refreshAll();
  } catch (ex) {
    toast.error(errorMessage(ex).detail);
  }
}

function handleItem(item: NotifyItem) {
  handleTarget.value = item;
  handleResult.value = '';
  handleVisible.value = true;
}

async function submitHandle() {
  const target = handleTarget.value;
  if (!target?.bizId) {
    toast.warning(t('该通知不支持处理'));
    return;
  }
  handleSaving.value = true;
  try {
    const res = await notifyApi.handle(target.bizId, handleResult.value.trim() || t('已处理'));
    if (res.code !== 0) {
      toast.error(res.message || t('操作失败'));
      return;
    }
    toast.success(t('操作成功'));
    handleVisible.value = false;
    if (selectedItem.value?.id === target.id) selectedItem.value = { ...selectedItem.value, handled: true };
    refreshAll();
  } catch (ex) {
    toast.error(errorMessage(ex).detail);
  } finally {
    handleSaving.value = false;
  }
}

async function removeItems(list: NotifyItem[]) {
  if (!list.length) return;
  const removedIds = list.map((item) => item.id);
  try {
    await Promise.all(list.map((item) => notifyApi.remove(item.id)));
    toast.success(t('删除成功'));
    items.value = items.value.filter((item) => !removedIds.includes(item.id));
    total.value = Math.max(0, total.value - removedIds.length);
    selected.value = selected.value.filter((id) => !removedIds.includes(id));
    if (selectedItem.value && removedIds.includes(selectedItem.value.id)) selectedItem.value = null;
    refreshAll();
  } catch (ex) {
    toast.error(errorMessage(ex).detail);
  }
}

function goto(item: NotifyItem) {
  if (!isInternalUrl(item.link)) return;
  void router.push(item.link!);
}

// ── 通知偏好 ──
async function openPreferences(section: 'channels' | 'device' = 'channels') {
  prefSection.value = section;
  prefVisible.value = true;
  prefLoading.value = true;
  pushToken.value = readPushToken();
  try {
    const res = await notifyApi.preferences();
    prefs.value = Array.isArray(res.data) ? res.data : [];
    if (!prefs.value.length) {
      prefs.value = NOTIFY_CATEGORIES.map((item) => ({ category: item, channels: [...NOTIFY_CHANNELS] }));
    }
  } catch {
    prefs.value = NOTIFY_CATEGORIES.map((item) => ({ category: item, channels: [...NOTIFY_CHANNELS] }));
  } finally {
    prefLoading.value = false;
  }
}

function channelsOf(pref: NotifyPreference): string[] {
  const raw: unknown = pref.channels;
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === 'string') return raw.split(',').map((item) => item.trim()).filter(Boolean);
  return [...NOTIFY_CHANNELS];
}

function toggleChannel(pref: NotifyPreference, channel: string, checked: boolean) {
  const set = new Set(channelsOf(pref));
  if (checked) set.add(channel);
  else set.delete(channel);
  pref.channels = Array.from(set);
}

async function savePreferences() {
  prefSaving.value = true;
  try {
    await Promise.all(
      prefs.value.map((pref) => {
        const channels = Array.isArray(pref.channels) ? pref.channels.join(',') : String(pref.channels ?? '');
        return notifyApi.savePreferences(pref.category, channels);
      }),
    );
    toast.success(t('保存成功'));
    prefVisible.value = false;
  } catch (ex) {
    toast.error(errorMessage(ex).detail);
  } finally {
    prefSaving.value = false;
  }
}

// ── 推送设备（F-04） ──
function readPushToken(): string {
  try {
    return window.localStorage?.getItem(PUSH_TOKEN_KEY) ?? '';
  } catch {
    return '';
  }
}

function ensurePushToken(): string {
  let token = readPushToken();
  if (!token) {
    token = `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    try {
      window.localStorage?.setItem(PUSH_TOKEN_KEY, token);
    } catch {
      /* ignore */
    }
  }
  return token;
}

function detectPlatform(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/Android/i.test(ua)) return 'Android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS';
  return 'Web';
}

async function registerDevice() {
  pushBusy.value = true;
  try {
    const token = ensurePushToken();
    const res = await notifyApi.registerDevice(token, detectPlatform());
    if (res.code !== 0) {
      toast.error(res.message || t('设备注册失败'));
      return;
    }
    pushToken.value = token;
    toast.success(t('设备注册成功'));
  } catch (ex) {
    toast.error(errorMessage(ex).detail);
  } finally {
    pushBusy.value = false;
  }
}

async function unregisterDevice() {
  if (!pushToken.value) return;
  pushBusy.value = true;
  try {
    const res = await notifyApi.unregisterDevice(pushToken.value);
    if (res.code !== 0) {
      toast.error(res.message || t('设备注销失败'));
      return;
    }
    toast.success(t('设备已注销'));
    pushToken.value = '';
    try {
      window.localStorage?.removeItem(PUSH_TOKEN_KEY);
    } catch {
      /* ignore */
    }
  } catch (ex) {
    toast.error(errorMessage(ex).detail);
  } finally {
    pushBusy.value = false;
  }
}

function onMediaChange(event: MediaQueryListEvent) {
  isNarrow.value = event.matches;
}

onMounted(() => {
  refreshAll();
  media = window.matchMedia('(max-width: 1199px)');
  isNarrow.value = media.matches;
  media.addEventListener('change', onMediaChange);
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
      onCount: (next) => (unread.value = next),
      onNotification: () => refreshAll(),
    },
  );
  stream.start();
});

onBeforeUnmount(() => {
  media?.removeEventListener('change', onMediaChange);
  stream?.stop();
  stream = null;
});
</script>

<style scoped>
.notify-page {
  gap: var(--cube-sp-4);
}
.notify-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--cube-sp-3);
}
.notify-head__main {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--cube-sp-3);
  min-width: 0;
}
.notify-head__text {
  min-width: 0;
}
.notify-head__text p {
  margin-top: 2px;
}
.notify-head__actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--cube-sp-2);
}
.notify-grid {
  display: grid;
  grid-template-columns: 200px minmax(0, 1fr) 360px;
  gap: var(--cube-sp-4);
  align-items: start;
}
.notify-pane {
  min-width: 0;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: var(--cube-radius-lg);
  background: rgb(var(--v-theme-surface));
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
}
.notify-cats {
  display: flex;
  flex-direction: column;
  padding: var(--cube-sp-3);
}
.notify-pane__hd {
  padding: var(--cube-sp-2) var(--cube-sp-2) var(--cube-sp-3);
  color: var(--cube-on-surface-variant, rgba(0, 0, 0, 0.6));
  font-size: var(--cube-fs-caption);
  font-weight: 600;
  letter-spacing: 0.04em;
}
.notify-cat-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.notify-cat {
  display: flex;
  align-items: center;
  gap: var(--cube-sp-2);
  width: 100%;
  padding: 8px var(--cube-sp-3);
  border: 0;
  border-radius: var(--cube-radius-lg);
  background: transparent;
  color: inherit;
  cursor: pointer;
  text-align: start;
  transition: background var(--cube-motion);
}
.notify-cat:hover {
  background: rgba(var(--v-theme-on-surface), 0.06);
}
.notify-cat.is-active {
  background: rgba(var(--v-theme-primary), 0.12);
  color: rgb(var(--v-theme-primary));
  font-weight: 600;
}
.notify-cat__label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.notify-cat__count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 20px;
  padding: 0 6px;
  border-radius: var(--cube-radius-pill);
  background: rgba(var(--v-theme-on-surface), 0.08);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.notify-cat__count.is-zero {
  opacity: 0.5;
}
.notify-cat.is-active .notify-cat__count {
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
  opacity: 1;
}
.notify-cats__footer {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: auto;
}
.notify-list-pane {
  display: flex;
  flex-direction: column;
  max-height: calc(100vh - 190px);
  min-height: 420px;
  overflow: hidden;
}
.notify-list-hd {
  display: flex;
  flex-direction: column;
  gap: var(--cube-sp-2);
  padding: var(--cube-sp-3) var(--cube-sp-4) var(--cube-sp-2);
  border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.notify-list-hd__top {
  display: flex;
  align-items: center;
  gap: var(--cube-sp-2);
}
.notify-list-hd__title {
  font-weight: 600;
  font-size: 15px;
}
.notify-filters {
  display: flex;
  flex-direction: column;
  gap: var(--cube-sp-2);
}
.notify-filters__row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--cube-sp-2);
}
.notify-filter__key {
  flex: 1 1 180px;
  min-width: 150px;
}
.notify-filter__date {
  flex: 1 1 120px;
  max-width: 150px;
}
.notify-filter__actions {
  display: flex;
  align-items: center;
  gap: var(--cube-sp-2);
  margin-inline-start: auto;
}
.notify-selectbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--cube-sp-2);
  min-height: 28px;
}
.notify-check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--cube-on-surface-variant, rgba(0, 0, 0, 0.6));
  font-size: var(--cube-fs-caption);
  cursor: pointer;
}
.notify-check input,
.notify-row__check input {
  width: 15px;
  height: 15px;
  accent-color: rgb(var(--v-theme-primary));
  cursor: pointer;
}
.notify-list {
  flex: 1;
  min-height: 240px;
  overflow-y: auto;
}
.notify-skeleton {
  padding: 0 var(--cube-sp-3);
}
.notify-row {
  display: flex;
  align-items: flex-start;
  gap: var(--cube-sp-2);
  padding: 12px var(--cube-sp-4);
  border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  cursor: pointer;
  outline: none;
}
.notify-row:hover {
  background: rgba(var(--v-theme-on-surface), 0.04);
}
.notify-row:focus-visible {
  box-shadow: inset 0 0 0 2px rgba(var(--v-theme-primary), 0.4);
}
.notify-row.is-unread {
  background: rgba(var(--v-theme-primary), 0.04);
}
.notify-row.is-active {
  background: rgba(var(--v-theme-primary), 0.1);
  box-shadow: inset 3px 0 0 rgb(var(--v-theme-primary));
}
.notify-row__check {
  padding-top: 3px;
}
.notify-dot {
  flex: none;
  width: 8px;
  height: 8px;
  margin-top: 6px;
  border-radius: 50%;
  background: rgb(var(--v-theme-primary));
}
.notify-dot.is-read {
  background: rgba(var(--v-theme-on-surface), 0.24);
}
.notify-row__body {
  flex: 1;
  min-width: 0;
}
.notify-row__title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--cube-sp-1);
  font-size: 13px;
}
.notify-row__title-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.notify-row.is-unread .notify-row__title-text {
  font-weight: 600;
}
.notify-row__desc {
  display: -webkit-box;
  overflow: hidden;
  margin-top: 3px;
  color: var(--cube-on-surface-variant, rgba(0, 0, 0, 0.6));
  font-size: 12px;
  line-height: 1.5;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
}
.notify-row__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--cube-sp-2);
  margin-top: 5px;
  color: var(--cube-on-surface-variant, rgba(0, 0, 0, 0.6));
  font-size: 11px;
}
.notify-row__cat {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.notify-list-ft {
  display: flex;
  align-items: center;
  gap: var(--cube-sp-2);
  padding: var(--cube-sp-2) var(--cube-sp-4);
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.notify-page-size {
  max-width: 96px;
}
.notify-detail-pane {
  position: sticky;
  top: var(--cube-sp-4);
  display: flex;
  flex-direction: column;
  max-height: calc(100vh - 190px);
  min-height: 420px;
  overflow: hidden;
}
.notify-detail-hd {
  display: flex;
  align-items: center;
  gap: var(--cube-sp-2);
  padding: var(--cube-sp-2) var(--cube-sp-3);
}
.notify-detail-hd__title {
  font-weight: 600;
  font-size: 14px;
}
.notify-detail-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: var(--cube-sp-4);
}
.notify-detail-title {
  margin-bottom: var(--cube-sp-2);
  font-size: 18px;
  font-weight: 700;
  line-height: 1.4;
  word-break: break-word;
}
.notify-detail-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--cube-sp-2);
}
.notify-detail-empty {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  padding: var(--cube-sp-4);
}
.notify-detail-empty-text {
  padding: var(--cube-sp-4) 0;
  text-align: center;
}
.notify-detail-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--cube-sp-2);
  padding: var(--cube-sp-2) var(--cube-sp-3);
}
.notify-detail-ft {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--cube-sp-2);
  padding: var(--cube-sp-1) var(--cube-sp-2);
}
.notify-detail-kv {
  display: grid;
  grid-template-columns: 80px minmax(0, 1fr);
  gap: 6px var(--cube-sp-2);
  margin-top: var(--cube-sp-4);
  padding-top: var(--cube-sp-3);
  border-top: 1px dashed rgba(var(--v-border-color), var(--v-border-opacity));
  font-size: 12px;
}
.notify-detail-kv dt {
  color: var(--cube-on-surface-variant, rgba(0, 0, 0, 0.6));
}
.notify-detail-kv dd {
  margin: 0;
  overflow-wrap: anywhere;
}
.notify-md {
  color: rgb(var(--v-theme-on-surface));
  font-size: 13px;
  line-height: 1.75;
  overflow-wrap: anywhere;
}
.notify-md :deep(p) {
  margin: 0 0 10px;
}
.notify-md :deep(p:last-child) {
  margin-bottom: 0;
}
.notify-md :deep(h1),
.notify-md :deep(h2),
.notify-md :deep(h3) {
  margin: 12px 0 8px;
  font-weight: 600;
  line-height: 1.4;
}
.notify-md :deep(ul),
.notify-md :deep(ol) {
  margin: 0 0 10px;
  padding-inline-start: 20px;
}
.notify-md :deep(code) {
  padding: 1px 4px;
  border-radius: var(--cube-radius-sm);
  background: rgba(var(--v-theme-on-surface), 0.08);
  font-family: var(--cube-font-mono, ui-monospace, Consolas, monospace);
  font-size: 12px;
}
.notify-md :deep(pre) {
  overflow-x: auto;
  margin: 0 0 10px;
  padding: 10px 12px;
  border-radius: var(--cube-radius);
  background: rgba(var(--v-theme-on-surface), 0.06);
}
.notify-md :deep(pre code) {
  padding: 0;
  background: transparent;
}
.notify-md :deep(a) {
  color: rgb(var(--v-theme-primary));
}
.notify-md :deep(blockquote) {
  margin: 0 0 10px;
  padding-inline-start: 12px;
  border-inline-start: 3px solid rgba(var(--v-theme-primary), 0.4);
  color: var(--cube-on-surface-variant, rgba(0, 0, 0, 0.6));
}
.notify-md :deep(table) {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 10px;
}
.notify-md :deep(th),
.notify-md :deep(td) {
  padding: 6px 8px;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  text-align: start;
}
@media (max-width: 1439px) {
  .notify-grid {
    grid-template-columns: 190px minmax(0, 1fr) 330px;
  }
}
@media (max-width: 1199px) {
  .notify-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .notify-cats {
    overflow-x: auto;
  }
  .notify-pane__hd,
  .notify-cats__footer,
  .notify-cats .v-divider {
    display: none;
  }
  .notify-cat-list {
    flex-direction: row;
    gap: var(--cube-sp-2);
  }
  .notify-cat {
    width: auto;
    flex: none;
    padding: 6px var(--cube-sp-3);
    border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
    border-radius: var(--cube-radius-pill);
  }
  .notify-list-pane,
  .notify-detail-pane {
    position: static;
    max-height: none;
    min-height: 0;
  }
  .notify-detail-pane {
    display: none;
  }
  .notify-grid.is-mobile-detail .notify-cats,
  .notify-grid.is-mobile-detail .notify-list-pane {
    display: none;
  }
  .notify-grid.is-mobile-detail .notify-detail-pane {
    display: flex;
  }
  .notify-detail-body {
    overflow-y: visible;
  }
}
@media (max-width: 599px) {
  .notify-head__actions {
    width: 100%;
  }
  .notify-filter__date {
    max-width: none;
    flex: 1 1 120px;
  }
  .notify-list-ft {
    flex-wrap: wrap;
  }
}
</style>
