<template>
  <v-layout class="app-layout">
    <!-- 侧边栏：宽屏常驻（256/72），窄屏为抽屉（B-01/B-10） -->
    <v-navigation-drawer
      v-model="drawerModel"
      :rail="!isNarrow && appStore.collapsed"
      :permanent="!isNarrow"
      :temporary="isNarrow"
      :width="256"
      :rail-width="72"
      class="app-sider"
    >
      <div class="sider-logo" @click="router.push('/home')">
        <img v-if="!isRail && siteLogo" :src="siteLogo" class="logo-image" alt="" />
        <span v-else class="logo-text">{{ isRail ? logoInitial : siteName }}</span>
      </div>
      <v-divider />

      <div v-if="!isRail && quickLinks.length" class="sider-quick">
        <div class="sider-quick__title">{{ t('快捷入口') }}</div>
        <div class="d-flex flex-wrap ga-1">
          <v-chip
            v-for="item in quickLinks"
            :key="item.id"
            size="x-small"
            variant="tonal"
            :prepend-icon="resolveMenuIcon((item as any).icon)"
            @click="goMenu(item.url!)"
          >
            {{ item.displayName || item.name }}
          </v-chip>
        </div>
      </div>

      <v-list
        v-model:opened="openKeys"
        :selected="[activeMenuUrl || route.path]"
        density="compact"
        nav
        class="menu-list cube-scroll"
      >
        <MenuTree :menus="sideMenus" />
      </v-list>
    </v-navigation-drawer>

    <!-- 顶栏 -->
    <v-app-bar :height="56" density="compact" flat class="app-header">
      <v-app-bar-nav-icon :title="t('菜单')" @click="toggleSidebar" />

      <v-breadcrumbs :items="breadcrumbs" density="compact" class="d-none d-sm-flex app-breadcrumbs" />

      <v-spacer />

      <NotifyBell />

      <v-btn
        v-if="menuSearchEnabled"
        icon="mdi-magnify"
        variant="text"
        :title="t('搜索菜单（Ctrl+K）')"
        :aria-label="t('搜索菜单')"
        @click="openMenuSearch"
      />
      <v-btn icon="mdi-refresh" variant="text" :title="t('刷新当前页')" :aria-label="t('刷新当前页')" @click="refreshPage" />

      <LanguageSwitch />

      <!-- 主题：浅色 / 深色 / 跟随系统（B-07） -->
      <v-menu location="bottom end">
        <template #activator="{ props }">
          <v-btn
            v-bind="props"
            :icon="appStore.darkMode ? 'mdi-weather-night' : 'mdi-weather-sunny'"
            variant="text"
            :title="t('主题')"
            :aria-label="t('主题')"
          />
        </template>
        <v-list density="compact">
          <v-list-item :title="t('浅色')" prepend-icon="mdi-weather-sunny" :active="appStore.themeMode === 'light'" @click="appStore.setThemeMode('light')" />
          <v-list-item :title="t('深色')" prepend-icon="mdi-weather-night" :active="appStore.themeMode === 'dark'" @click="appStore.setThemeMode('dark')" />
          <v-list-item :title="t('跟随系统')" prepend-icon="mdi-theme-light-dark" :active="appStore.themeMode === 'system'" @click="appStore.setThemeMode('system')" />
        </v-list>
      </v-menu>

      <!-- 租户切换（B-04） -->
      <v-menu v-if="tenantOptions.length" location="bottom end">
        <template #activator="{ props }">
          <v-btn v-bind="props" variant="text" prepend-icon="mdi-domain" class="tenant-btn d-none d-md-flex">
            {{ currentTenantLabel }}
            <v-icon end icon="mdi-chevron-down" size="18" />
          </v-btn>
        </template>
        <v-list density="compact" min-width="220">
          <v-list-subheader>{{ t('切换租户') }}</v-list-subheader>
          <v-list-item
            v-for="tenant in tenantOptions"
            :key="tenant.id"
            :title="tenantLabel(tenant)"
            :active="isCurrentTenant(tenant)"
            :disabled="tenantSwitching"
            @click="switchTenant(tenant.id)"
          />
        </v-list>
      </v-menu>

      <!-- 用户信息区（B-03） -->
      <v-menu location="bottom end">
        <template #activator="{ props }">
          <v-btn v-bind="props" variant="text" class="user-menu-btn">
            <v-avatar size="28" color="primary">
              <v-img v-if="userStore.avatar" :src="userStore.avatar" alt="" />
              <span v-else class="text-white text-body-small">{{ (userStore.displayName || 'U').charAt(0) }}</span>
            </v-avatar>
            <span class="ms-2 d-none d-sm-inline user-name">{{ userStore.displayName }}</span>
          </v-btn>
        </template>
        <v-list density="compact" min-width="240">
          <div class="user-card">
            <v-avatar size="40" color="primary">
              <v-img v-if="userStore.avatar" :src="userStore.avatar" alt="" />
              <span v-else class="text-white">{{ (userStore.displayName || 'U').charAt(0) }}</span>
            </v-avatar>
            <div class="min-width-0">
              <div class="font-weight-medium text-truncate">{{ userStore.displayName }}</div>
              <div class="cube-caption text-truncate">{{ roleText }}</div>
            </div>
          </div>
          <v-divider />
          <v-list-item prepend-icon="mdi-view-dashboard-outline" :title="t('工作台')" @click="router.push('/home')" />
          <v-list-item prepend-icon="mdi-account-outline" :title="t('个人中心')" @click="router.push('/account/profile')" />
          <v-list-item prepend-icon="mdi-shield-account-outline" :title="t('安全中心')" @click="router.push('/account/security')" />
          <v-list-item v-if="userStore.userInfo?.enableTenant" prepend-icon="mdi-domain" :title="t('我的租户')" @click="router.push('/account/tenants')" />
          <v-list-item prepend-icon="mdi-bell-outline" :title="t('通知中心')" @click="router.push('/notify')" />
          <template v-if="isSystemAdmin">
            <v-divider />
            <v-list-subheader>{{ t('系统管理') }}</v-list-subheader>
            <v-list-item prepend-icon="mdi-shield-key-outline" :title="t('角色权限')" @click="router.push('/admin/role-permission')" />
            <v-list-item prepend-icon="mdi-account-cog-outline" :title="t('用户角色')" @click="router.push('/admin/user-roles')" />
            <v-list-item prepend-icon="mdi-cog-outline" :title="t('设置中心')" @click="router.push('/admin/settings')" />
            <v-list-item prepend-icon="mdi-folder-outline" :title="t('文件管理')" @click="router.push('/admin/files')" />
            <v-list-item prepend-icon="mdi-tools" :title="t('系统工具')" @click="router.push('/admin/special')" />
          </template>
          <v-divider />
          <v-list-item prepend-icon="mdi-logout" :title="t('退出登录')" @click="handleLogout" />
        </v-list>
      </v-menu>
    </v-app-bar>

    <!-- 内容 -->
    <v-main>
      <div class="app-content">
        <!-- 多标签（B-05） -->
        <div v-if="tabs.length" class="tab-strip" role="tablist" :aria-label="t('多标签页')">
          <v-chip
            v-for="tab in tabs"
            :key="tab.id"
            :color="tab.id === activeTabId ? 'primary' : undefined"
            :variant="tab.id === activeTabId ? 'flat' : 'tonal'"
            size="small"
            :closable="tab.closable"
            role="tab"
            :aria-selected="tab.id === activeTabId"
            aria-haspopup="menu"
            tabindex="0"
            class="tab-chip"
            @click="activateTab(tab)"
            @click:close="closeTabAndNavigate(tab.id)"
            @keydown="onTabKeydown($event, tab)"
            @contextmenu="openTabMenu($event, tab)"
          >
            {{ tab.title }}
          </v-chip>
          <v-menu location="bottom end">
            <template #activator="{ props }">
              <v-btn v-bind="props" variant="text" size="small" :title="t('更多')">{{ t('更多') }}</v-btn>
            </template>
            <v-list density="compact">
              <v-list-item prepend-icon="mdi-refresh" :title="t('刷新当前')" @click="refreshPage" />
              <v-list-item
                prepend-icon="mdi-close-box-outline"
                :title="t('关闭当前')"
                :disabled="!activeTabMenuState.close"
                @click="closeActiveTab"
              />
              <v-list-item
                prepend-icon="mdi-close-box-multiple-outline"
                :title="t('关闭其它')"
                :disabled="!activeTabMenuState.closeOthers"
                @click="closeOthers"
              />
              <v-list-item
                prepend-icon="mdi-close-box-multiple"
                :title="t('关闭全部')"
                :disabled="!activeTabMenuState.closeAll"
                @click="closeAll"
              />
            </v-list>
          </v-menu>
        </div>
        <TabContextMenu ref="tabMenu" :tabs="tabs" @select="handleTabMenu" />
        <!-- 用户导航：本人账户 / 管理员查看目标用户；无上下文时不渲染，页面无需重复放置 -->
        <UserNav />
        <router-view v-slot="{ Component }">
          <component :is="Component" :key="refreshVersion" />
        </router-view>
      </div>
    </v-main>

    <!-- 菜单搜索（Ctrl+K，B-06） -->
    <v-dialog v-model="menuSearchVisible" max-width="620" scrollable>
      <v-card>
        <v-card-text class="pb-2">
          <v-text-field
            ref="menuSearchInput"
            v-model="menuKeyword"
            :label="t('搜索菜单')"
            :placeholder="t('输入菜单名称，回车跳转')"
            prepend-inner-icon="mdi-magnify"
            variant="outlined"
            density="comfortable"
            hide-details
            autofocus
            @keydown.enter.prevent="openFirstSearchResult"
          />
        </v-card-text>
        <v-divider />
        <v-list v-if="searchResults.length" density="compact" max-height="420" class="overflow-y-auto cube-scroll">
          <v-list-item
            v-for="result in searchResults"
            :key="result.menu.id"
            :title="result.menu.displayName || result.menu.name"
            :subtitle="result.path || result.menu.url"
            @click="goMenu(result.menu.url!)"
          >
            <template #prepend>
              <v-icon :icon="resolveMenuIcon((result.menu as any).icon)" />
            </template>
            <template #append>
              <v-icon v-if="result.menu.newWindow" icon="mdi-open-in-new" size="16" />
            </template>
          </v-list-item>
        </v-list>
        <v-empty-state v-else icon="mdi-file-search-outline" :title="t('没有匹配的菜单')" :text="t('换个关键字试试')" />
      </v-card>
    </v-dialog>

    <!-- AI 助手：登录后所有布局页面显示，组件读取站点配置控制开关 -->
    <AiAssistant />
  </v-layout>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  closeAllTabs,
  closeOtherTabs,
  closeTab,
  createTab,
  openTab,
  shouldAutoCollapseSidebar,
  type TabItem,
} from '@newlifex/cube';
import MenuTree from '@/components/MenuTree.vue';
import UserNav from '@/components/UserNav.vue';
import LanguageSwitch from '@/components/LanguageSwitch.vue';
import NotifyBell from '@/components/NotifyBell.vue';
import AiAssistant from '@/components/AiAssistant.vue';
import TabContextMenu from '@/components/TabContextMenu.vue';
import { useAppStore } from '@/stores/app';
import { useUserStore } from '@/stores/user';
import {
  findMenuChain,
  isExternalMenuUrl,
  normalizeMenuUrl,
  quickMenus,
  resolveMenuIcon,
  searchMenus,
  visibleMenus,
} from '@/utils/menu';
import { buildSwitcherOptions, isUnauthorizedError, tenantErrorMessage } from '@/utils/myTenants';
import { switchTenant as switchTenantRequest } from '@/utils/tenantApi';
import { tenantSwitching, TenantSwitchBusyError } from '@/utils/tenantSwitchLock';
import { toast } from '@/utils/toast';
import { getTabMenuState, type TabMenuAction } from '@/utils/tabMenu';
import { refreshTabTitles, resolveTabTitle } from '@/utils/tabTitle';
import { clearRefreshSession } from '@/utils/tokenRefreshState';
import { t } from '@/i18n';

const route = useRoute();
const router = useRouter();
const appStore = useAppStore();
const userStore = useUserStore();

const siteName = computed(() => appStore.siteConfig?.name || t('魔方管理平台'));
const siteLogo = computed(() => appStore.siteConfig?.logo || '');
const logoInitial = computed(() => (siteName.value || t('魔')).charAt(0));

// ── 多标签页（B-05） ──
const tabs = ref<TabItem[]>([]);
const activeTabId = ref('');
/** 路由视图的刷新计数；递增后只重建当前页面，不整页刷新 */
const refreshVersion = ref(0);
const tabMenu = ref<InstanceType<typeof TabContextMenu> | null>(null);
// 会话级恢复：刷新页面保留，关闭浏览器即清理
const TABS_KEY = 'cube.vuetify.tabs';

function tabStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage ?? window.localStorage : null;
  } catch {
    return null;
  }
}

function loadTabs() {
  const store = tabStorage();
  if (!store) return;
  try {
    const raw = store.getItem(TABS_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as TabItem[];
    if (Array.isArray(parsed)) tabs.value = parsed.filter((item) => item?.id && item?.fullPath);
  } catch {
    /* ignore */
  }
}

function saveTabs() {
  try {
    tabStorage()?.setItem(TABS_KEY, JSON.stringify(tabs.value));
  } catch {
    /* ignore */
  }
}

function ensureHomeTab() {
  if (tabs.value.length) return;
  tabs.value = [createTab('/home', '/home', t('首页'))];
  activeTabId.value = tabs.value[0].id;
}

function tabTitle(): string {
  const routeTitle = typeof route.meta.title === 'string' ? route.meta.title : '';
  return resolveTabTitle(userStore.menus ?? [], route.path, routeTitle);
}

/** 菜单加载完成后统一纠正已打开页签：包括未激活标签的旧语言与旧内部路由名 */
function syncTabTitles() {
  const next = refreshTabTitles(tabs.value, userStore.menus ?? [], router);
  if (next === tabs.value) return;
  tabs.value = next;
  saveTabs();
}

function syncTab() {
  const tab = createTab(route.path, route.fullPath, tabTitle());
  tabs.value = openTab(tabs.value, tab);
  activeTabId.value = tab.id;
  saveTabs();
}

function activateTab(tab: TabItem) {
  if (tab.id === activeTabId.value) return;
  void router.push(tab.fullPath);
}

function openTabMenu(event: MouseEvent | KeyboardEvent, tab: TabItem) {
  void tabMenu.value?.open(event, tab);
}

function onTabKeydown(event: KeyboardEvent, tab: TabItem) {
  if (event.target !== event.currentTarget) return;
  if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
    event.preventDefault();
    void tabMenu.value?.open(event, tab);
    return;
  }
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    activateTab(tab);
  }
}

function closeTabAndNavigate(id: string) {
  const result = closeTab(tabs.value, id, activeTabId.value);
  tabs.value = result.tabs;
  saveTabs();
  if (result.nextActiveId) {
    activeTabId.value = result.nextActiveId;
    const next = tabs.value.find((item) => item.id === result.nextActiveId);
    if (next) void router.push(next.fullPath);
  }
}

const activeTab = computed(() => tabs.value.find((tab) => tab.id === activeTabId.value) ?? null);
const activeTabMenuState = computed(() => getTabMenuState(tabs.value, activeTabId.value));

async function navigateFromTabMenu(fullPath: string) {
  try {
    await router.push(fullPath);
  } catch {
    // 导航被取消时保持当前页面，菜单动作已执行的状态不回滚。
  }
}

async function handleTabMenu(action: TabMenuAction, tab: TabItem) {
  const wasActive = activeTabId.value === tab.id;

  if (action === 'refresh') {
    if (!wasActive) await navigateFromTabMenu(tab.fullPath);
    refreshVersion.value += 1;
    return;
  }

  if (action === 'close') {
    const result = closeTab(tabs.value, tab.id, activeTabId.value);
    tabs.value = result.tabs;
    saveTabs();
    if (!wasActive) return;
    const next =
      (result.nextActiveId ? tabs.value.find((item) => item.id === result.nextActiveId) : undefined) ??
      tabs.value[0];
    if (!next) return;
    activeTabId.value = next.id;
    await navigateFromTabMenu(next.fullPath);
    return;
  }

  if (action === 'closeOthers') {
    tabs.value = closeOtherTabs(tabs.value, tab.id);
    saveTabs();
    if (!wasActive || !tabs.value.some((item) => item.id === activeTabId.value)) {
      activeTabId.value = tab.id;
      await navigateFromTabMenu(tab.fullPath);
    }
    return;
  }

  tabs.value = closeAllTabs(tabs.value);
  saveTabs();
  const home = tabs.value.find((item) => !item.closable) ?? tabs.value[0];
  if (!home) return;
  activeTabId.value = home.id;
  await navigateFromTabMenu(home.fullPath);
}

function closeActiveTab() {
  const tab = activeTab.value;
  if (tab) void handleTabMenu('close', tab);
}

function closeOthers() {
  const tab = activeTab.value;
  if (tab) void handleTabMenu('closeOthers', tab);
}

function closeAll() {
  const tab = activeTab.value;
  if (tab) void handleTabMenu('closeAll', tab);
}

function refreshPage() {
  refreshVersion.value += 1;
}

// ── 菜单与面包屑（B-02） ──
const openKeys = ref<string[]>([]);
const menuKeyword = ref('');
const menuSearchVisible = ref(false);
const menuSearchInput = ref<{ focus?: () => void } | null>(null);

const sideMenus = computed(() => visibleMenus(userStore.menus ?? []));
const quickLinks = computed(() => quickMenus(sideMenus.value));
const menuSearchEnabled = computed(() => appStore.siteConfig?.features?.menuSearch !== false);

const searchResults = computed(() =>
  menuKeyword.value.trim() ? searchMenus(userStore.menus ?? [], menuKeyword.value, 12) : [],
);

const activeChain = computed(() => findMenuChain(userStore.menus ?? [], route.path));
const activeMenuUrl = computed(() => {
  const chain = activeChain.value;
  return chain.length ? (chain[chain.length - 1].url ?? '') : '';
});

const breadcrumbs = computed(() => {
  const special: Record<string, string> = {
    '/home': t('首页'),
    '/notify': t('通知中心'),
    '/account/profile': t('个人资料'),
    '/account/security': t('安全设置'),
    '/admin/role-permission': t('角色权限'),
    '/admin/user-roles': t('用户角色'),
    '/admin/settings': t('设置中心'),
    '/admin/files': t('文件管理'),
    '/admin/db': t('数据库'),
    '/admin/lov': t('值集'),
    '/admin/widgets': t('工作台部件'),
    '/admin/notify-send': t('通知发送'),
    '/admin/special': t('系统工具'),
  };
  const items: Array<{ title: string; to?: string; disabled?: boolean }> = [
    { title: t('首页'), to: '/home', disabled: false },
  ];
  if (route.path === '/home') return items;

  const chain = activeChain.value;
  if (chain.length) {
    for (let index = 0; index < chain.length; index++) {
      const item = chain[index];
      const isLast = index === chain.length - 1;
      items.push({
        title: item.displayName || item.name,
        to: isLast || !item.url ? undefined : normalizeMenuUrl(item.url),
        disabled: isLast,
      });
    }
    return items;
  }
  const title = special[route.path] || (route.meta.title ? t(route.meta.title as string) : '');
  if (title) items.push({ title, disabled: true });
  return items;
});

function syncOpenKeys() {
  for (const item of activeChain.value) {
    if (item.children?.length) {
      const key = 'sub-' + item.id;
      if (!openKeys.value.includes(key)) openKeys.value = [...openKeys.value, key];
    }
  }
}

function openMenuSearch() {
  menuKeyword.value = '';
  menuSearchVisible.value = true;
  nextTick(() => menuSearchInput.value?.focus?.());
}

function openFirstSearchResult() {
  const first = searchResults.value[0];
  if (first?.menu.url) goMenu(first.menu.url);
}

function goMenu(url: string) {
  menuSearchVisible.value = false;
  if (!url) return;
  if (isExternalMenuUrl(url)) {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  void router.push(normalizeMenuUrl(url));
}

function onHotkey(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    openMenuSearch();
  }
}

// ── 用户 / 角色 / 租户（B-03 / B-04） ──
const isSystemAdmin = computed(() => !!userStore.userInfo?.isSystemAdmin);
const roleText = computed(() => {
  const info = userStore.userInfo as (typeof userStore.userInfo & { roles?: Array<{ name?: string }> }) | null;
  const roles = info?.roles;
  if (Array.isArray(roles) && roles.length) return roles.map((item) => item.name).filter(Boolean).join('、');
  return info?.roleName || t('角色');
});

interface TenantOption {
  id: number;
  name?: string;
  code?: string;
}

const tenantOptions = computed<TenantOption[]>(() => buildSwitcherOptions(userStore.userInfo));

function tenantLabel(tenant: TenantOption): string {
  if (tenant.id === 0) return t('管理后台');
  return tenant.name || tenant.code || String(tenant.id);
}

function isCurrentTenant(tenant: TenantOption): boolean {
  return Number(userStore.userInfo?.tenantId ?? 0) === Number(tenant.id ?? 0);
}

const currentTenantLabel = computed(() => {
  const info = userStore.userInfo;
  if (!info?.enableTenant) return '';
  if (!info.tenantId) return t('管理后台');
  return info.tenantName || info.tenantCode || String(info.tenantId);
});

async function switchTenant(tenantId: number) {
  try {
    await switchTenantRequest(tenantId);
    toast.success(t('租户已切换'));
    window.location.reload();
  } catch (ex) {
    // 已有切换在进行：与我的租户页共用同一把锁，重复调用静默忽略
    if (ex instanceof TenantSwitchBusyError || isUnauthorizedError(ex)) return;
    toast.error(tenantErrorMessage(ex, t('切换租户失败')));
  }
}

async function handleLogout() {
  clearRefreshSession();
  await userStore.logout();
  try {
    tabStorage()?.removeItem(TABS_KEY);
  } catch {
    /* ignore */
  }
  await router.push('/login');
}

// ── 响应式（B-10） ──
const isNarrow = ref(false);
const drawer = ref(true);
let autoCollapsed = false;

const isRail = computed(() => !isNarrow.value && appStore.collapsed);

/** 窄屏用独立状态驱动抽屉，避免污染桌面端折叠偏好 */
const drawerModel = computed({
  get: () => (isNarrow.value ? appStore.mobileDrawer : drawer.value),
  set: (value: boolean) => {
    if (isNarrow.value) appStore.mobileDrawer = value;
    else drawer.value = value;
  },
});

function toggleSidebar() {
  if (isNarrow.value) appStore.mobileDrawer = !appStore.mobileDrawer;
  else appStore.toggleCollapsed();
}

function syncResponsive() {
  const narrow = shouldAutoCollapseSidebar(window.innerWidth);
  isNarrow.value = narrow;
  if (narrow) {
    appStore.mobileDrawer = false;
    // 自动折叠不写入用户偏好，避免在手机上打开后把桌面端也永久折叠
    if (!appStore.collapsed) {
      appStore.collapsed = true;
      autoCollapsed = true;
    }
  } else {
    drawer.value = true;
    if (autoCollapsed) {
      appStore.collapsed = false;
      autoCollapsed = false;
    }
  }
}

watch(
  () => route.fullPath,
  () => {
    syncTab();
    syncOpenKeys();
    if (isNarrow.value) appStore.mobileDrawer = false;
  },
);

// ── 初始化 ──
async function init() {
  loadTabs();
  ensureHomeTab();
  syncResponsive();
  try {
    await appStore.fetchSiteConfig();
  } catch {
    /* 站点配置失败不阻塞 */
  }
  try {
    await appStore.fetchSkinSetting();
  } catch {
    /* 皮肤设置失败不阻塞 */
  }
  try {
    await userStore.fetchUserInfo();
    await userStore.fetchMenus();
    syncTabTitles();
    syncOpenKeys();
  } catch {
    await router.push('/login');
  }
  syncTab();
}

onMounted(() => {
  void init();
  window.addEventListener('resize', syncResponsive);
  window.addEventListener('keydown', onHotkey);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', syncResponsive);
  window.removeEventListener('keydown', onHotkey);
});
</script>

<style scoped>
.app-sider {
  border-inline-end: 1px solid var(--cube-outline-variant, rgba(0, 0, 0, 0.08));
}
.sider-logo {
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: var(--cube-fs-card-title);
  cursor: pointer;
  overflow: hidden;
  white-space: nowrap;
}
.logo-image {
  max-height: 32px;
  max-width: 180px;
}
.logo-text {
  letter-spacing: 0.02em;
}
.sider-quick {
  padding: var(--cube-sp-2) var(--cube-sp-3);
  border-block-end: 1px solid var(--cube-outline-variant, rgba(0, 0, 0, 0.08));
}
.sider-quick__title {
  font-size: var(--cube-fs-caption);
  color: var(--cube-on-surface-variant, rgba(0, 0, 0, 0.6));
  margin-bottom: var(--cube-sp-1);
}
.menu-list {
  padding-top: var(--cube-sp-1);
  overflow-y: auto;
  height: calc(100vh - 120px);
}
.app-header {
  border-block-end: 1px solid var(--cube-outline-variant, rgba(0, 0, 0, 0.08));
}
.app-breadcrumbs {
  min-width: 0;
}
.app-content {
  padding: var(--cube-sp-4);
}
.tab-strip {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--cube-sp-2);
  margin-bottom: var(--cube-sp-3);
}
.tab-chip {
  transition: background var(--cube-motion), color var(--cube-motion);
}
.user-menu-btn {
  text-transform: none;
}
.user-name {
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.user-card {
  display: flex;
  align-items: center;
  gap: var(--cube-sp-2);
  padding: var(--cube-sp-2) var(--cube-sp-3);
  min-width: 0;
}
.min-width-0 {
  min-width: 0;
}
.tenant-btn {
  text-transform: none;
}
@media (max-width: 767px) {
  .app-content {
    padding: var(--cube-sp-2);
    padding-bottom: calc(var(--cube-sp-4) + env(safe-area-inset-bottom, 0px));
  }
  /* 触屏优化（B-10）：可点区域不小于 40px，标签条可横向滚动 */
  .app-header :deep(.v-btn) {
    min-width: 40px;
    min-height: 40px;
  }
  .tab-strip {
    flex-wrap: nowrap;
    overflow-x: auto;
    padding-bottom: 2px;
  }
  .tab-chip {
    flex: 0 0 auto;
  }
}
</style>
