import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('@/api', () => ({
  default: { client: { get } },
}));

vi.mock('@/plugins/vuetify', () => ({
  themeName: (dark: boolean) => (dark ? 'cubeDark' : 'cubeLight'),
}));

import { useAppStore } from '@/stores/app';
import { normalizeDefaultTheme } from '@/utils/theme';

const THEME_KEY = 'cube.vuetify.theme';

function installStorage(entries: Record<string, string> = {}, systemDark = false) {
  const store = new Map(Object.entries(entries));
  const localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
    clear: () => store.clear(),
  };
  vi.stubGlobal('window', {
    localStorage,
    matchMedia: (query: string) => ({
      matches: systemDark && query.includes('dark'),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  });
  return localStorage;
}

describe('Vuetify 皮肤默认主题设置', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    get.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('归一化后端主题值，system 保持跟随系统，非法值忽略', () => {
    expect(normalizeDefaultTheme('system')).toBe('system');
    expect(normalizeDefaultTheme('DARK')).toBe('dark');
    expect(normalizeDefaultTheme(' light ')).toBe('light');
    expect(normalizeDefaultTheme('auto')).toBeNull();
    expect(normalizeDefaultTheme('unknown')).toBeNull();
    expect(normalizeDefaultTheme(undefined)).toBeNull();
  });

  it('用户未选择主题时应用站点默认主题且不写入本地偏好', async () => {
    const storage = installStorage();
    get.mockResolvedValue({ data: { code: 0, data: { defaultTheme: 'dark' } } });
    const store = useAppStore();

    await store.fetchSkinSetting();

    expect(get).toHaveBeenCalledWith('/Admin/Vuetify');
    expect(store.themeMode).toBe('dark');
    expect(store.darkMode).toBe(true);
    expect(store.vuetifyTheme).toBe('cubeDark');
    expect(storage.getItem(THEME_KEY)).toBeNull();
  });

  it('站点默认 system 映射为跟随系统，且不落盘', async () => {
    const storage = installStorage({}, true);
    get.mockResolvedValue({ data: { defaultTheme: 'system' } });
    const store = useAppStore();
    // 先改成浅色，验证读取后确实切回了跟随系统（系统当前为深色）
    store.themeMode = 'light';

    await store.fetchSkinSetting();

    expect(store.themeMode).toBe('system');
    expect(store.darkMode).toBe(true);
    expect(store.vuetifyTheme).toBe('cubeDark');
    expect(storage.getItem(THEME_KEY)).toBeNull();
  });

  it('用户已手动选择主题时不被站点默认值覆盖', async () => {
    const storage = installStorage({ [THEME_KEY]: 'light' });
    get.mockResolvedValue({ data: { code: 0, data: { defaultTheme: 'dark' } } });
    const store = useAppStore();

    await store.fetchSkinSetting();

    expect(store.themeMode).toBe('light');
    expect(store.darkMode).toBe(false);
    expect(storage.getItem(THEME_KEY)).toBe('light');
  });

  it('用户手动选择跟随系统后保留偏好，不被站点默认值覆盖', async () => {
    const storage = installStorage();
    get.mockResolvedValue({ data: { defaultTheme: 'dark' } });
    const store = useAppStore();

    store.setThemeMode('system');
    expect(storage.getItem(THEME_KEY)).toBe('system');

    await store.fetchSkinSetting();

    expect(store.themeMode).toBe('system');
    expect(storage.getItem(THEME_KEY)).toBe('system');
  });

  it('用户手动切换主题照旧写入本地偏好', () => {
    const storage = installStorage();
    const store = useAppStore();

    store.setThemeMode('dark');
    expect(storage.getItem(THEME_KEY)).toBe('dark');
    expect(store.darkMode).toBe(true);

    store.toggleDarkMode();
    expect(storage.getItem(THEME_KEY)).toBe('light');
    expect(store.themeMode).toBe('light');
  });

  it('兼容直接返回配置对象与 PascalCase 字段', async () => {
    installStorage();
    get.mockResolvedValue({ data: { DefaultTheme: 'light' } });
    const store = useAppStore();

    await store.fetchSkinSetting();

    expect(store.themeMode).toBe('light');
  });

  it('非法主题值保持原主题且不落盘', async () => {
    const storage = installStorage();
    get.mockResolvedValue({ data: { code: 0, data: { defaultTheme: 'sepia' } } });
    const store = useAppStore();

    await store.fetchSkinSetting();

    expect(store.themeMode).toBe('system');
    expect(storage.getItem(THEME_KEY)).toBeNull();
  });

  it('读取设置失败不抛出，保持原主题', async () => {
    installStorage({ [THEME_KEY]: 'dark' });
    get.mockRejectedValue(new Error('network'));
    const store = useAppStore();

    await expect(store.fetchSkinSetting()).resolves.toBeUndefined();
    expect(store.themeMode).toBe('dark');
    expect(store.darkMode).toBe(true);
  });

  it('只读取一次皮肤设置，重复调用不再请求', async () => {
    installStorage();
    get.mockResolvedValue({ data: { defaultTheme: 'dark' } });
    const store = useAppStore();

    await store.fetchSkinSetting();
    store.setThemeMode('light');
    await store.fetchSkinSetting();

    expect(get).toHaveBeenCalledTimes(1);
    expect(store.themeMode).toBe('light');
  });
});
