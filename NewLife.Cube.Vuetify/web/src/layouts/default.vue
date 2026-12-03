<template>
  <v-layout class="app-layout">
    <!-- 侧边栏：宽屏常驻，窄屏为抽屉 -->
    <v-navigation-drawer
      v-model="drawer"
      :rail="!isNarrow && appStore.collapsed"
      :permanent="!isNarrow"
      :temporary="isNarrow"
      width="240"
      class="app-sider"
    >
      <div class="sider-logo" @click="router.push('/home')">
        <img v-if="!appStore.collapsed && siteLogo" :src="siteLogo" class="logo-image" alt="" />
        <span v-else>{{ appStore.collapsed ? '魔' : siteName }}</span>
      </div>
      <v-divider />
      <v-list v-model:opened="openKeys" :selected="[route.path]" density="compact" nav class="menu-list">
        <MenuTree :menus="filteredMenus" />
      </v-list>
    </v-navigation-drawer>

    <!-- 顶栏 -->
    <v-app-bar density="compact" flat class="app-header">
      <v-app-bar-nav-icon @click="toggleSidebar" />
      <v-breadcrumbs :items="breadcrumbs" density="compact" class="d-none d-sm-flex" />
      <v-spacer />
      <v-btn icon="mdi-magnify" variant="text" title="搜索菜单（Ctrl+K）" @click="openMenuSearch" />
      <v-btn icon="mdi-refresh" variant="text" title="刷新当前页" @click="refreshPage" />
      <LanguageSwitch />
      <v-btn
        :icon="appStore.darkMode ? 'mdi-weather-night' : 'mdi-weather-sunny'"
        variant="text"
        :title="appStore.darkMode ? '切换到浅色主题' : '切换到深色主题'"
        @click="appStore.toggleDarkMode"
      />
      <v-menu location="bottom end">
        <template #activator="{ props }">
          <v-btn v-bind="props" variant="text" class="user-menu-btn">
            <v-avatar size="28" color="primary">
              <v-img v-if="userStore.avatar" :src="userStore.avatar" alt="" />
              <span v-else class="text-white">{{ (userStore.displayName || 'U').charAt(0) }}</span>
            </v-avatar>
            <span class="ml-2 d-none d-sm-inline">{{ userStore.displayName }}</span>
          </v-btn>
        </template>
        <v-list density="compact">
          <v-list-item prepend-icon="mdi-account-outline" title="个人资料" @click="router.push('/account/profile')" />
          <v-list-item prepend-icon="mdi-shield-account-outline" title="安全设置" @click="router.push('/account/security')" />
          <template v-if="tenantOptions.length">
            <v-divider />
            <v-list-subheader>切换租户</v-list-subheader>
            <v-list-item
              v-for="tenant in tenantOptions"
              :key="tenant.id"
              :title="`${tenant.name || tenant.code}（${tenant.id === 0 ? '管理后台' : '租户'}）`"
              @click="switchTenant(tenant.id, tenant.code ?? '')"
            />
          </template>
          <v-divider />
          <v-list-item prepend-icon="mdi-logout" title="退出登录" @click="handleLogout" />
        </v-list>
      </v-menu>
    </v-app-bar>

    <!-- 内容 -->
    <v-main>
      <div class="app-content">
        <div v-if="tabs.length > 1" class="tab-strip">
          <v-chip
            v-for="t in tabs"
            :key="t.id"
            :color="t.id === activeTabId ? 'primary' : undefined"
            :variant="t.id === activeTabId ? 'flat' : 'tonal'"
            size="small"
            :closable="t.closable"
            @click="activateTab(t)"
            @click:close="closeTabAndNavigate(t.id)"
          >
            {{ t.title }}
          </v-chip>
          <v-menu location="bottom end">
            <template #activator="{ props }">
              <v-btn v-bind="props" variant="text" size="small">更多</v-btn>
            </template>
            <v-list density="compact">
              <v-list-item title="关闭其它" @click="closeOthers" />
              <v-list-item title="关闭全部" @click="closeAll" />
            </v-list>
          </v-menu>
        </div>
        <router-view />
      </div>
    </v-main>

    <!-- 菜单搜索（Ctrl+K） -->
    <v-dialog v-model="menuSearchVisible" max-width="560" scrollable>
      <v-card>
        <v-card-text class="pt-4">
          <v-text-field
            ref="menuSearchInput"
            v-model="menuKeyword"
            label="搜索菜单"
            placeholder="输入菜单名称，回车跳转"
            prepend-inner-icon="mdi-magnify"
            variant="outlined"
            density="comfortable"
            hide-details
            autofocus
            @keyup.enter="openFirstSearchResult"
          />
        </v-card-text>
        <v-divider />
        <v-list v-if="searchResults.length" density="compact" height="360" class="overflow-y-auto">
          <v-list-item v-for="item in searchResults" :key="item.url" :title="item.displayName || item.name" :subtitle="item.url" @click="goMenu(item.url)">
            <template #prepend>
              <v-icon :icon="resolveMenuIcon((item as any).icon)" />
            </template>
          </v-list-item>
        </v-list>
        <v-empty-state v-else icon="mdi-file-search-outline" title="没有匹配的菜单" text="换个关键字试试" />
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
import LanguageSwitch from '@/components/LanguageSwitch.vue';
import AiAssistant from '@/components/AiAssistant.vue';
import { useAppStore } from '@/stores/app';
import { useUserStore } from '@/stores/user';
import cubeApi from '@/api';
import { filterMenus, findMenuChain, flattenMenus, resolveMenuIcon } from '@/utils/menu';
import { saveTenant } from '@/utils/tenant';
import { toast } from '@/utils/toast';

const route = useRoute();
const router = useRouter();
const appStore = useAppStore();
const userStore = useUserStore();

const siteName = computed(() => appStore.siteConfig?.name || '魔方管理平台');
const siteLogo = computed(() => appStore.siteConfig?.logo || '');

// ── 多标签页 ──
const tabs = ref<TabItem[]>([]);
const activeTabId = ref('');
const TABS_KEY = 'cube.vuetify.tabs';

function loadTabs() {
  try {
    const raw = localStorage.getItem(TABS_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as TabItem[];
    if (Array.isArray(parsed)) tabs.value = parsed.filter((item) => item?.id && item?.fullPath);
  } catch {
    /* ignore */
  }
}

function saveTabs() {
  try {
    localStorage.setItem(TABS_KEY, JSON.stringify(tabs.value));
  } catch {
    /* ignore */
  }
}

function ensureHomeTab() {
  if (tabs.value.length) return;
  tabs.value = [createTab('/home', '/home', '首页')];
  activeTabId.value = tabs.value[0].id;
}

function syncTab() {
  const chain = findMenuChain(userStore.menus, route.path);
  const title = chain.length ? chain[chain.length - 1].displayName || chain[chain.length - 1].name : (route.meta.title as string) || route.path;
  const tab = createTab(route.path, route.fullPath, title);
  tabs.value = openTab(tabs.value, tab);
  activeTabId.value = tab.id;
  saveTabs();
}

function activateTab(tab: TabItem) {
  if (tab.id === activeTabId.value) return;
  void router.push(tab.fullPath);
}

function closeTabAndNavigate(id: string) {
  const result = closeTab(tabs.value, id, activeTabId.value);
  tabs.value = result.tabs;
  saveTabs();
  if (result.nextActiveId) {
    activeTabId.value = result.nextActiveId;
    const next = tabs.value.find((t) => t.id === result.nextActiveId);
    if (next) void router.push(next.fullPath);
  }
}

function closeOthers() {
  tabs.value = closeOtherTabs(tabs.value, activeTabId.value);
  saveTabs();
}

function closeAll() {
  tabs.value = closeAllTabs(tabs.value);
  const home = tabs.value[0];
  if (home) {
    activeTabId.value = home.id;
    void router.push(home.fullPath);
  }
  saveTabs();
}

// ── 菜单与面包屑 ──
const openKeys = ref<string[]>([]);
const menuKeyword = ref('');
const menuSearchVisible = ref(false);
const menuSearchInput = ref<{ focus?: () => void } | null>(null);

const searchResults = computed(() => {
  const keyword = menuKeyword.value.trim().toLowerCase();
  const source = keyword ? filterMenus(userStore.menus, keyword) : userStore.menus;
  // 只保留可跳转的叶子节点，避免回车落到上级目录
  return flattenMenus(source).filter((item) => !!item.url && !item.children?.length).slice(0, 30);
});

const filteredMenus = computed(() => filterMenus(userStore.menus, ''));

const breadcrumbs = computed(() => {
  const special: Record<string, string> = {
    '/home': '首页',
    '/account/profile': '个人资料',
    '/account/security': '安全设置',
  };
  const items = [{ title: '首页', to: '/home', disabled: false }];
  if (special[route.path]) {
    if (route.path !== '/home') items.push({ title: special[route.path], to: '', disabled: true });
    return items;
  }
  const chain = findMenuChain(userStore.menus, route.path);
  const names = chain.slice(1).map((item) => item.displayName || item.name);
  if (names.length) for (const name of names) items.push({ title: name, to: '', disabled: true });
  else if (route.meta.title && route.path !== '/home') items.push({ title: route.meta.title as string, to: '', disabled: true });
  return items;
});

function syncOpenKeys() {
  const chain = findMenuChain(userStore.menus, route.path);
  for (const item of chain) {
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
  if (first?.url) goMenu(first.url);
}

function goMenu(url: string) {
  menuSearchVisible.value = false;
  void router.push(url);
}

function onHotkey(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    openMenuSearch();
  }
}

// ── 用户菜单 / 租户 ──
const tenantOptions = computed(() => {
  const info = userStore.userInfo;
  if (!info?.enableTenant) return [];
  const list = [...(info.tenants ?? [])];
  if (info.isSystemAdmin) list.unshift({ id: 0, name: '管理后台' });
  return list;
});

async function switchTenant(tenantId: number, code: string) {
  try {
    const res = await cubeApi.user.switchTenant(tenantId);
    if (res.code !== 0) {
      toast.error(res.message || '切换租户失败');
      return;
    }
    saveTenant(code);
    toast.success('租户已切换');
    window.location.reload();
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : '切换租户失败');
  }
}

async function handleLogout() {
  await userStore.logout();
  try {
    localStorage.removeItem(TABS_KEY);
  } catch {
    /* ignore */
  }
  await router.push('/login');
}

function refreshPage() {
  window.location.reload();
}

// ── 响应式 ──
const isNarrow = ref(false);
const drawer = ref(true);
let autoCollapsed = false;

function toggleSidebar() {
  if (isNarrow.value) drawer.value = !drawer.value;
  else appStore.toggleCollapsed();
}

function syncResponsive() {
  const narrow = shouldAutoCollapseSidebar(window.innerWidth);
  isNarrow.value = narrow;
  if (narrow) {
    drawer.value = false;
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
    drawer.value = !isNarrow.value;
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
    await userStore.fetchUserInfo();
    await userStore.fetchMenus();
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
  border-right: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.sider-logo {
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: 16px;
  cursor: pointer;
  overflow: hidden;
  white-space: nowrap;
}
.logo-image {
  max-height: 32px;
  max-width: 180px;
}
.menu-list {
  padding-top: 4px;
}
.app-content {
  padding: 16px;
}
.tab-strip {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}
@media (max-width: 767px) {
  .app-content {
    padding: 8px;
  }
}
</style>
