/**
 * 主题（深色模式）持久化与页面应用。
 */
const STORAGE_KEY = 'cube.vuetify.theme';

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** 读取主题偏好；缺省跟随系统 */
export function loadDarkMode(): boolean {
  const store = storage();
  if (store) {
    const saved = store.getItem(STORAGE_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
  }
  try {
    return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

/** 保存主题偏好 */
export function saveDarkMode(dark: boolean): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(STORAGE_KEY, dark ? 'dark' : 'light');
  } catch {
    /* ignore */
  }
}

/**
 * 应用主题到页面根元素（Vuetify 主题由 v-app 驱动，这里只同步 color-scheme 供原生控件跟随）。
 *
 * @param dark 是否深色
 * @param target 目标元素，默认 document.documentElement
 */
export function applyDarkMode(dark: boolean, target?: HTMLElement | null): void {
  const el = target ?? (typeof document !== 'undefined' ? document.documentElement : null);
  if (!el) return;
  el.style.colorScheme = dark ? 'dark' : 'light';
}
