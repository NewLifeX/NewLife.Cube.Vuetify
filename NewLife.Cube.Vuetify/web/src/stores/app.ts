import { defineStore } from 'pinia';
import type { SiteConfig } from '@newlifex/cube';
import cubeApi from '@/api';
import {
  applyDarkMode,
  loadThemeMode,
  resolveDark,
  saveThemeMode,
  systemPrefersDark,
  watchSystemTheme,
  type ThemeMode,
} from '@/utils/theme';
import { themeName } from '@/plugins/vuetify';

const COLLAPSED_KEY = 'cube.vuetify.collapsed';

function loadCollapsed(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage?.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

function saveCollapsed(value: boolean): void {
  try {
    window.localStorage?.setItem(COLLAPSED_KEY, value ? '1' : '0');
  } catch {
    /* ignore */
  }
}

export const useAppStore = defineStore('app', {
  state: () => ({
    /** 侧栏折叠（持久化，B-07） */
    collapsed: loadCollapsed(),
    /** 主题偏好：light / dark / system */
    themeMode: loadThemeMode() as ThemeMode,
    /** 当前是否深色（由 themeMode 解析） */
    darkMode: resolveDark(),
    siteConfig: null as SiteConfig | null,
    /** 移动端抽屉是否打开（B-10） */
    mobileDrawer: false,
  }),
  getters: {
    /** Vuetify 主题名 */
    vuetifyTheme(state): string {
      return themeName(state.darkMode);
    },
  },
  actions: {
    toggleCollapsed() {
      this.collapsed = !this.collapsed;
      saveCollapsed(this.collapsed);
    },
    setCollapsed(value: boolean) {
      this.collapsed = value;
      saveCollapsed(value);
    },
    /** 切换主题偏好并持久化 */
    setThemeMode(mode: ThemeMode) {
      this.themeMode = mode;
      saveThemeMode(mode);
      this.applyTheme();
    },
    /** 在浅色/深色之间切换（来自顶栏的一键切换） */
    toggleDarkMode() {
      this.setThemeMode(this.darkMode ? 'light' : 'dark');
    },
    applyTheme() {
      this.darkMode = this.themeMode === 'system' ? systemPrefersDark() : this.themeMode === 'dark';
      applyDarkMode(this.darkMode);
    },
    /** 系统主题变化监听（App 挂载时调用，返回取消函数） */
    watchSystem() {
      return watchSystemTheme(() => {
        if (this.themeMode === 'system') this.applyTheme();
      });
    },
    async fetchSiteConfig() {
      const res = await cubeApi.site.getSite();
      if (res.data) this.siteConfig = res.data;
    },
  },
});
