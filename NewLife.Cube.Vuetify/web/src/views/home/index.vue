<template>
  <div class="home-page">
    <v-skeleton-loader v-if="loading && !view" type="article, card, card" />

    <v-alert v-else-if="error && !view" type="error" variant="tonal" class="mb-4" :title="t('工作台加载失败')">
      {{ error }}
      <template #append>
        <v-btn variant="text" @click="reload">{{ t('重试') }}</v-btn>
      </template>
    </v-alert>

    <template v-else>
      <div class="banner">
        <div>
          <div class="text-headline-small font-weight-bold">{{ greeting }}，{{ view?.displayName || '-' }}</div>
          <div class="text-body-medium text-medium-emphasis mt-1">
            {{ today }}<span v-if="view?.roleText"> · {{ view.roleText }}</span>
          </div>
        </div>
        <div class="d-flex ga-2">
          <v-btn
            v-if="isSystemAdmin"
            variant="tonal"
            prepend-icon="mdi-stethoscope"
            @click="diagnoseVisible = true"
          >
            {{ t('AI 诊断') }}
          </v-btn>
          <v-btn v-if="!layoutEditing" variant="tonal" prepend-icon="mdi-view-dashboard-edit" @click="startLayoutEdit">{{ t('编辑布局') }}</v-btn>
          <template v-else>
            <v-btn variant="tonal" :loading="savingLayout" prepend-icon="mdi-content-save" @click="saveLayoutChanges">{{ t('保存') }}</v-btn>
            <v-btn variant="tonal" :loading="savingLayout" prepend-icon="mdi-backup-restore" @click="resetLayoutChanges">{{ t('重置') }}</v-btn>
            <v-btn variant="text" @click="cancelLayoutEdit">{{ t('完成') }}</v-btn>
          </template>
          <v-btn :loading="loading" variant="tonal" prepend-icon="mdi-refresh" @click="reload">{{ t('刷新') }}</v-btn>
        </div>
      </div>

      <v-alert v-if="layoutTip" type="info" variant="tonal" density="compact" class="mb-4">{{ layoutTip }}</v-alert>

      <div v-if="layoutEditing && hiddenWidgets.length" class="mb-4">
        <div class="text-body-medium text-medium-emphasis mb-2">{{ t('已隐藏的卡片') }}</div>
        <div class="d-flex flex-wrap ga-2">
          <v-chip
            v-for="widget in hiddenWidgets"
            :key="widget.name"
            prepend-icon="mdi-eye-outline"
            @click="restoreWidget(widget.name)"
          >
            {{ widget.title }}{{ t('（点击恢复）') }}
          </v-chip>
        </div>
      </div>

      <v-alert v-if="error" type="warning" variant="tonal" density="compact" class="mb-4">{{ error }}</v-alert>

      <v-row v-if="view?.kpis.length" class="mb-2">
        <v-col v-for="kpi in view.kpis" :key="kpi.name" cols="12" sm="6" md="3">
          <v-card :class="['kpi', `kpi-${kpi.color}`]" :ripple="Boolean(kpi.url)" @click="openKpi(kpi.url)">
            <v-card-text>
              <div class="text-body-medium text-medium-emphasis">{{ kpi.label }}</div>
              <div class="text-headline-large font-weight-bold mt-1">{{ kpi.value }}</div>
              <div v-if="kpi.trend" class="text-body-small text-medium-emphasis mt-1">{{ kpi.trend }}</div>
            </v-card-text>
          </v-card>
        </v-col>
      </v-row>

      <v-row v-if="visibleWidgets.length">
        <v-col
          v-for="widget in visibleWidgets"
          :key="widget.name"
          cols="12"
          :md="widget.cols"
          :draggable="layoutEditing"
          @dragstart="onDragStart(widget.name)"
          @dragover.prevent
          @drop="onDropOn(widget.name)"
        >
          <v-card class="widget" :data-widget="widget.name">
            <v-card-title class="d-flex align-center text-body-large">
              <span>{{ widget.title }}</span>
              <v-spacer />
              <v-btn
                v-if="layoutEditing"
                icon="mdi-eye-off-outline"
                size="small"
                variant="text"
                :title="t('隐藏卡片')"
                @click="hideWidget(widget.name)"
              />
            </v-card-title>
            <v-card-text>
              <!-- 监控曲线 -->
              <template v-if="widget.kind === 'monitor'">
                <svg v-if="monitorPoints.length > 1" :viewBox="`0 0 ${chart.width} ${chart.height}`" class="monitor-chart" preserveAspectRatio="none">
                  <polyline class="line-cpu" :points="chart.cpuPoints" />
                  <polyline class="line-mem" :points="chart.memPoints" />
                </svg>
                <div v-else class="monitor-placeholder">{{ t('图表加载中…') }}</div>
                <div class="d-flex ga-4 text-body-small text-medium-emphasis">
                  <span class="legend-cpu">CPU {{ latestMonitor?.cpu ?? 0 }}%</span>
                  <span class="legend-mem">{{ t('内存') }} {{ latestMonitor?.memory ?? 0 }}%</span>
                  <span v-if="latestMonitor?.memUsed != null && latestMonitor?.memTotal">
                    {{ latestMonitor.memUsed }} / {{ latestMonitor.memTotal }} MB
                  </span>
                </div>
              </template>

              <!-- 个人信息 -->
              <template v-else-if="widget.kind === 'profile' && widget.profile">
                <div class="d-flex align-center ga-3 mb-3">
                  <v-avatar color="primary" size="44">{{ widget.profile.initial }}</v-avatar>
                  <div>
                    <div class="font-weight-bold">{{ widget.profile.displayName }}</div>
                    <div class="d-flex flex-wrap ga-2 mt-1">
                      <v-chip size="small" :color="widget.profile.online ? 'success' : 'default'" variant="tonal">
                        {{ widget.profile.online ? t('在线') : t('离线') }}
                      </v-chip>
                      <v-chip v-for="role in widget.profile.roles" :key="role" size="small" variant="tonal">{{ role }}</v-chip>
                    </div>
                  </div>
                </div>
                <div class="profile-rows">
                  <div v-for="(row, index) in widget.profile.rows" :key="row.key" class="profile-row">
                    <span class="profile-label">{{ profileLabels[index] || row.key }}</span>
                    <span class="profile-value">{{ row.text }}</span>
                  </div>
                </div>
              </template>

              <!-- 快捷入口 -->
              <template v-else-if="widget.kind === 'quickLinks'">
                <div v-if="widget.links?.length" class="quick-grid">
                  <v-btn
                    v-for="link in widget.links"
                    :key="link.url"
                    :to="normalizeMenuUrl(link.url)"
                    variant="outlined"
                    class="quick-tile"
                  >
                    <v-icon :icon="quickIcon(link.url)" size="20" />
                    <span>{{ link.name }}</span>
                  </v-btn>
                </div>
                <v-empty-state v-else icon="mdi-link-variant" :title="t('暂无快捷入口')" />
              </template>

              <!-- 登录与在线 -->
              <template v-else-if="widget.kind === 'loginLog'">
                <v-row density="compact">
                  <v-col cols="12" sm="6">
                    <div class="text-body-small text-medium-emphasis mb-1">{{ t('最近登录') }}</div>
                    <v-list v-if="widget.logins?.length" density="compact">
                      <v-list-item v-for="(item, index) in widget.logins" :key="`login-${index}`">
                        <template #prepend>
                          <v-avatar size="28" color="primary" variant="tonal" class="mr-3">
                            <span v-if="initialOf(item.title) !== '?'" class="text-body-small">{{ initialOf(item.title) }}</span>
                            <v-icon v-else icon="mdi-account-outline" size="16" />
                          </v-avatar>
                        </template>
                        <v-list-item-title>{{ item.title }}</v-list-item-title>
                        <v-list-item-subtitle>{{ item.subtitle }} · {{ item.time }}</v-list-item-subtitle>
                      </v-list-item>
                    </v-list>
                    <v-empty-state v-else icon="mdi-login" :title="t('暂无登录记录')" />
                  </v-col>
                  <v-col cols="12" sm="6">
                    <div class="text-body-small text-medium-emphasis mb-1">{{ t('在线用户') }}</div>
                    <v-list v-if="widget.onlines?.length" density="compact">
                      <v-list-item v-for="(item, index) in widget.onlines" :key="`online-${index}`">
                        <template #prepend>
                          <v-avatar size="28" color="success" variant="tonal" class="mr-3">
                            <span v-if="initialOf(item.title) !== '?'" class="text-body-small">{{ initialOf(item.title) }}</span>
                            <v-icon v-else icon="mdi-account-outline" size="16" />
                          </v-avatar>
                        </template>
                        <v-list-item-title>{{ item.title }}</v-list-item-title>
                        <v-list-item-subtitle>{{ item.subtitle }} · {{ item.time }}</v-list-item-subtitle>
                      </v-list-item>
                    </v-list>
                    <v-empty-state v-else icon="mdi-account-group" :title="t('暂无在线用户')" />
                  </v-col>
                </v-row>
              </template>

              <!-- 键值卡 -->
              <template v-else-if="widget.kind === 'kv' && widget.rows?.length">
                <v-row v-for="row in widget.rows" :key="row.key" density="compact">
                  <v-col cols="4" class="text-medium-emphasis">{{ row.key }}</v-col>
                  <v-col cols="8">
                    <a v-if="row.link" :href="row.link.href" :target="row.link.external ? '_blank' : undefined" rel="noopener noreferrer">
                      {{ row.link.text }}
                    </a>
                    <span v-else>{{ row.text }}</span>
                  </v-col>
                </v-row>
              </template>

              <p v-else-if="widget.kind === 'text'" class="text-body-medium">{{ widget.text }}</p>

              <v-empty-state v-else icon="mdi-inbox-outline" :title="t('暂无数据')" />
            </v-card-text>
          </v-card>
        </v-col>
      </v-row>

      <v-empty-state v-if="view && !view.hasContent" icon="mdi-view-dashboard-outline" :title="t('暂无工作台数据')" />
    </template>

    <!-- AI 系统诊断（E-03）：仅系统管理员可用，后端按权限校验 -->
    <AiDiagnose v-model="diagnoseVisible" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  appendMonitorPoint,
  buildMonitorChart,
  buildWorkbenchView,
  buildWidgetLayout,
  createWidgetLayoutLoader,
  createWorkbenchLoader,
  mergeWidgetsWithLayout,
  moveWidget,
  MONITOR_POLL_INTERVAL,
  type MonitorPoint,
  type WidgetLayoutMap,
  type WorkbenchData,
  type WorkbenchWidgetView,
} from '@newlifex/cube';
import api from '@/api';
import AiDiagnose from '@/components/AiDiagnose.vue';
import { useUserStore } from '@/stores/user';
import { normalizeMenuUrl } from '@/utils/menu';
import { t } from '@/i18n';

const router = useRouter();
const userStore = useUserStore();
const loader = createWorkbenchLoader(api);
const layoutLoader = createWidgetLayoutLoader(api);

const diagnoseVisible = ref(false);
/** AI 诊断仅系统管理员显示入口，服务端仍会按权限校验（E-03） */
const isSystemAdmin = computed(() => !!userStore.userInfo?.isSystemAdmin);

const raw = ref<WorkbenchData | null>(null);
const loading = ref(false);
const error = ref('');
const monitorPoints = ref<MonitorPoint[]>([]);

// --- 卡片布局：拖动排序 / 隐藏 / 持久化 ---
const layout = ref<WidgetLayoutMap>({});
const visibleWidgets = ref<WorkbenchWidgetView[]>([]);
const hiddenWidgets = ref<WorkbenchWidgetView[]>([]);
const layoutEditing = ref(false);
const layoutDirty = ref(false);
const savingLayout = ref(false);
const draggingName = ref('');
const layoutTip = ref('');
let timer: ReturnType<typeof setInterval> | null = null;
let polling = false;

const profileLabels = [t('登录次数'), t('最后登录'), t('登录地址'), t('注册时间')];

/** 快捷入口图标：按目标路径猜一个语义图标，未知路径回退外链图标 */
function quickIcon(url?: string): string {
  const text = (url ?? '').toLowerCase();
  if (text.includes('user')) return 'mdi-account-plus';
  if (text.includes('role') || text.includes('permission')) return 'mdi-shield-account';
  if (text.includes('notify') || text.includes('message')) return 'mdi-bell-outline';
  if (text.includes('file') || text.includes('upload')) return 'mdi-folder-outline';
  if (text.includes('lov') || text.includes('tag')) return 'mdi-tag-outline';
  if (text.includes('menu')) return 'mdi-menu';
  if (text.includes('audit') || text.includes('log')) return 'mdi-history';
  if (text.includes('depart') || text.includes('dept') || text.includes('organ')) return 'mdi-office-building';
  if (text.includes('school') || text.includes('student')) return 'mdi-school-outline';
  if (text.includes('class') || text.includes('grade')) return 'mdi-google-classroom';
  if (text.includes('setting') || text.includes('config')) return 'mdi-cog-outline';
  if (text.includes('database') || text.includes('db')) return 'mdi-database-outline';
  return 'mdi-arrow-top-right';
}

/** 头像首字：取名称首个字符，空值用 ? 占位 */
function initialOf(title?: string): string {
  const text = (title ?? '').trim();
  return text && text !== '-' ? text.charAt(0).toUpperCase() : '?';
}

const view = computed(() => {
  if (!raw.value) return null;
  // 后端把已隐藏的卡片放在 hiddenWidgets，合并后才能在工作台里恢复
  const hidden = (raw.value as WorkbenchData & { hiddenWidgets?: WorkbenchData['widgets'] }).hiddenWidgets ?? [];
  const data: WorkbenchData = { ...raw.value, widgets: [...(raw.value.widgets ?? []), ...hidden] };
  return buildWorkbenchView(data);
});
const latestMonitor = computed(() => monitorPoints.value[monitorPoints.value.length - 1] ?? null);
const chart = computed(() => buildMonitorChart(monitorPoints.value, 320, 120));

const today = computed(() =>
  new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }),
);
const greeting = computed(() => {
  const hour = new Date().getHours();
  if (hour < 6) return t('夜深了');
  if (hour < 12) return t('早上好');
  if (hour < 14) return t('中午好');
  if (hour < 18) return t('下午好');
  return t('晚上好');
});

async function load(): Promise<void> {
  loading.value = true;
  error.value = '';
  try {
    const result = await loader.load();
    if (result.data) {
      raw.value = result.data;
      if (!layoutEditing.value) {
        layout.value = await layoutLoader.load();
        // 使用合并 hiddenWidgets 后的视图，保证隐藏卡片可在编辑模式下恢复
        applyLayout(view.value?.widgets ?? []);
      }
    } else error.value = result.error || t('工作台加载失败');
  } catch (ex) {
    error.value = ex instanceof Error ? ex.message : String(ex);
  } finally {
    loading.value = false;
  }
}

async function pollMonitor(): Promise<void> {
  if (polling) return;
  polling = true;
  try {
    monitorPoints.value = appendMonitorPoint(monitorPoints.value, await loader.pollMonitor());
  } catch {
    // 监控曲线属于增强信息，单次失败不打断工作台主流程
  } finally {
    polling = false;
  }
}

function startPolling(): void {
  if (timer) return;
  void pollMonitor();
  timer = setInterval(() => void pollMonitor(), MONITOR_POLL_INTERVAL);
}

function stopPolling(): void {
  if (!timer) return;
  clearInterval(timer);
  timer = null;
}

async function reload(): Promise<void> {
  await load();
  if (view.value?.hasChartWidget) startPolling();
  else stopPolling();
}

// --- 卡片布局 ---
function applyLayout(widgets: WorkbenchWidgetView[]): void {
  const merged = mergeWidgetsWithLayout(widgets, layout.value);
  visibleWidgets.value = merged.visible;
  hiddenWidgets.value = merged.hidden;
}

function startLayoutEdit(): void {
  layoutEditing.value = true;
  layoutDirty.value = false;
  layoutTip.value = t('拖动卡片调整顺序，点击眼睛图标可隐藏卡片');
}

function cancelLayoutEdit(): void {
  layoutEditing.value = false;
  layoutDirty.value = false;
  layoutTip.value = '';
  if (view.value) applyLayout(view.value.widgets);
}

function onDragStart(name: string): void {
  draggingName.value = name;
}

function onDropOn(target: string): void {
  if (!layoutEditing.value || !draggingName.value) return;
  visibleWidgets.value = moveWidget(visibleWidgets.value, draggingName.value, target);
  draggingName.value = '';
  layoutDirty.value = true;
}

function hideWidget(name: string): void {
  const index = visibleWidgets.value.findIndex((item) => item.name === name);
  if (index < 0) return;
  const [widget] = visibleWidgets.value.splice(index, 1);
  hiddenWidgets.value.push(widget);
  layoutDirty.value = true;
}

function restoreWidget(name: string): void {
  const index = hiddenWidgets.value.findIndex((item) => item.name === name);
  if (index < 0) return;
  const [widget] = hiddenWidgets.value.splice(index, 1);
  visibleWidgets.value.push(widget);
  layoutDirty.value = true;
}

async function saveLayoutChanges(): Promise<void> {
  savingLayout.value = true;
  try {
    const map = buildWidgetLayout(visibleWidgets.value, hiddenWidgets.value);
    if (await layoutLoader.save(map)) {
      layout.value = map;
      layoutDirty.value = false;
      layoutTip.value = t('布局已保存');
    } else {
      layoutTip.value = t('布局保存失败');
    }
  } finally {
    savingLayout.value = false;
  }
}

async function resetLayoutChanges(): Promise<void> {
  savingLayout.value = true;
  try {
    if (await layoutLoader.reset()) {
      layout.value = {};
      layoutDirty.value = false;
      layoutTip.value = t('布局已重置');
      if (view.value) applyLayout(view.value.widgets);
    } else {
      layoutTip.value = t('布局重置失败');
    }
  } finally {
    savingLayout.value = false;
  }
}

function openKpi(url?: string): void {
  if (url) void router.push(normalizeMenuUrl(url));
}

onMounted(async () => {
  await load();
  if (view.value?.hasChartWidget) startPolling();
});

onBeforeUnmount(stopPolling);
</script>

<style scoped>
.home-page {
  padding: 8px;
}

.banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
  padding: 20px 24px;
  border-radius: var(--cube-radius-lg);
  background: linear-gradient(120deg, var(--cube-primary, #1867c0) 0%, var(--cube-primary-lighten-1, #4a8ad4) 52%, #36cfc9 100%);
  color: #fff;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.08), 0 3px 6px -4px rgba(0, 0, 0, 0.12);
}

.banner :deep(.text-medium-emphasis) {
  color: rgba(255, 255, 255, 0.82) !important;
}

.banner .v-btn {
  background: rgba(255, 255, 255, 0.16);
  border: 1px solid rgba(255, 255, 255, 0.34);
  color: #fff;
}

.banner .v-btn:hover {
  background: rgba(255, 255, 255, 0.26);
  border-color: #fff;
}

/* 个人信息：标签 + 值单行排列，避免窄列换行 */
.profile-row {
  display: flex;
  align-items: baseline;
  gap: 12px;
  padding: 3px 0;
  font-size: var(--cube-fs-table);
}

.profile-row .profile-label {
  flex: 0 0 72px;
  color: rgb(var(--v-theme-on-surface-variant));
}

.profile-row .profile-value {
  flex: 1 1 auto;
  min-width: 0;
  word-break: break-all;
}

/* 快捷入口：图标磁贴 */
.quick-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(86px, 1fr));
  gap: 8px;
}

.quick-tile {
  height: 64px;
  font-size: 12px;
  text-transform: none;
  letter-spacing: 0;
  border-color: rgb(var(--v-border-color), var(--v-border-opacity));
}

.quick-tile :deep(.v-btn__content) {
  flex-direction: column;
  gap: 2px;
  line-height: 1.2;
}

.quick-tile .v-icon {
  margin: 0;
}

.monitor-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 120px;
  color: rgb(var(--v-theme-on-surface-variant));
  font-size: var(--cube-fs-caption);
  background: repeating-linear-gradient(0deg, transparent, transparent 27px, rgba(var(--v-border-color), 0.12) 28px);
}

.kpi {
  cursor: default;
  border-left: 3px solid #1867c0;
  height: 100%;
}

.kpi-green {
  border-left-color: #2e7d32;
}

.kpi-cyan {
  border-left-color: #00838f;
}

.kpi-orange {
  border-left-color: #ef6c00;
}

.kpi-red {
  border-left-color: #c62828;
}

.kpi-purple {
  border-left-color: #6a1b9a;
}

.kpi-grey {
  border-left-color: #616161;
}

.monitor-chart {
  width: 100%;
  height: 120px;
}

.line-cpu,
.line-mem {
  fill: none;
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
}

.line-cpu {
  stroke: #1867c0;
}

.line-mem {
  stroke: #2e7d32;
}

.legend-cpu::before,
.legend-mem::before {
  content: '';
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 2px;
  margin-right: 4px;
}

.legend-cpu::before {
  background: #1867c0;
}

.legend-mem::before {
  background: #2e7d32;
}

.widget-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
</style>
