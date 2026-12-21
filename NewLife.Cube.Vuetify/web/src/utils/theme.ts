/**
 * 主题偏好（浅色 / 深色 / 跟随系统）持久化与页面应用（B-07 / J-05）。
 *
 * - 偏好写入 localStorage；`system` 时监听 `prefers-color-scheme` 实时跟随；
 * - 应用主题时同步根元素 `color-scheme`、`data-theme` 与设计令牌 CSS 变量。
 */
import { applyDesignTokens } from '@/theme/tokens';

const STORAGE_KEY = 'cube.vuetify.theme';

/** 主题偏好 */
export type ThemeMode = 'light' | 'dark' | 'system';

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** 系统是否偏好深色 */
export function systemPrefersDark(): boolean {
  try {
    return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

/** 读取主题偏好；未设置时返回 system（跟随系统） */
export function loadThemeMode(): ThemeMode {
  const saved = storage()?.getItem(STORAGE_KEY);
  if (saved === 'dark' || saved === 'light' || saved === 'system') return saved;
  return 'system';
}

/** 是否已有用户主动选择的主题（未选择时允许应用站点默认值；手动选跟随系统也会保存为 system） */
export function hasThemeModePreference(): boolean {
  const store = storage();
  if (!store) return false;
  const saved = store.getItem(STORAGE_KEY);
  return saved === 'light' || saved === 'dark' || saved === 'system';
}

/** 将皮肤设置的 DefaultTheme 归一为界面主题模式；system 映射为跟随系统，非法值返回 null */
export function normalizeDefaultTheme(value: unknown): ThemeMode | null {
  const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (text === 'light' || text === 'dark' || text === 'system') return text;
  return null;
}

/** 保存主题偏好（仅用户手动切换时调用；站点默认值不落盘） */
export function saveThemeMode(mode: ThemeMode): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(STORAGE_KEY, mode);
  } catch {
    /* ignore */
  }
}

/** 偏好 → 是否深色 */
export function resolveDark(mode: ThemeMode = loadThemeMode()): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  return systemPrefersDark();
}

/** 读取主题偏好；缺省跟随系统（兼容旧调用） */
export function loadDarkMode(): boolean {
  return resolveDark(loadThemeMode());
}

/** 保存主题偏好（兼容旧调用：true=深色、false=浅色） */
export function saveDarkMode(dark: boolean): void {
  saveThemeMode(dark ? 'dark' : 'light');
}

/**
 * 应用主题到页面根元素。
 *
 * @param dark 是否深色
 * @param target 目标元素，默认 document.documentElement
 */
export function applyDarkMode(dark: boolean, target?: HTMLElement | null): void {
  const el = target ?? (typeof document !== 'undefined' ? document.documentElement : null);
  if (!el) return;
  el.style.colorScheme = dark ? 'dark' : 'light';
  applyDesignTokens(dark, el);
}

/**
 * 监听系统主题变化；返回取消函数。
 *
 * @param handler 系统深色状态变化回调
 * @returns 取消监听
 */
export function watchSystemTheme(handler: (dark: boolean) => void): () => void {
  try {
    if (typeof window === 'undefined' || !window.matchMedia) return () => undefined;
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (event: MediaQueryListEvent) => handler(event.matches);
    query.addEventListener?.('change', listener);
    return () => query.removeEventListener?.('change', listener);
  } catch {
    return () => undefined;
  }
}
