import { defineStore } from 'pinia';
import type { SiteConfig } from '@newlifex/cube';
import cubeApi from '@/api';
import {
  applyDarkMode,
  hasThemeModePreference,
  loadThemeMode,
  normalizeDefaultTheme,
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
    /** 皮肤专属设置是否已读取（成功或失败都只读取一次） */
    skinSettingLoaded: false,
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
    /** 切换主题偏好并应用；persist=false 用于应用站点默认值而不写入本地偏好 */
    setThemeMode(mode: ThemeMode, persist = true) {
      this.themeMode = mode;
      if (persist) saveThemeMode(mode);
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
    /** 读取皮肤专属设置，仅当用户尚未手动选择主题时应用站点默认明暗主题 */
    async fetchSkinSetting() {
      if (this.skinSettingLoaded) return;
      this.skinSettingLoaded = true;
      try {
        const res = await cubeApi.client.get('/Admin/Vuetify');
        // 兼容直接返回配置对象，以及 { code, data: {...} } 包装
        const body = res?.data as Record<string, unknown> | undefined;
        const inner = (body?.data ?? body ?? {}) as Record<string, unknown>;
        const mode = normalizeDefaultTheme(inner.defaultTheme ?? inner.DefaultTheme);
        if (mode && !hasThemeModePreference()) this.setThemeMode(mode, false);
      } catch {
        /* 皮肤设置读取失败沿用浏览器主题偏好，不阻塞页面 */
      }
    },
  },
});
