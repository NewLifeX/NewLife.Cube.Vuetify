/**
 * 设计令牌（J-05 唯一事实源）。
 *
 * 颜色/间距/圆角/密度/动效只在这里定义一次：
 * - Vuetify 主题色由 {@link LIGHT}/{@link DARK} 提供；
 * - 组件与页面样式统一引用 {@link applyDesignTokens} 写入的 `--cube-*` CSS 变量。
 *
 * 约定（与《Vuetify-设计说明》§3 一致）：正文 14px、表格 13px、说明 12px；
 * 间距走 4px 阶梯；圆角 2/4/8/16；卡片用「轻阴影 + 1px 描边」。
 */

/** 颜色令牌名 */
export type ColorToken =
  | 'primary'
  | 'primaryDarken1'
  | 'primaryLighten1'
  | 'primaryContrast'
  | 'secondary'
  | 'success'
  | 'warning'
  | 'error'
  | 'info'
  | 'background'
  | 'surface'
  | 'surfaceVariant'
  | 'outline'
  | 'outlineVariant'
  | 'onSurface'
  | 'onSurfaceVariant'
  | 'onSurfaceDisabled';

/** 浅色主题色板 */
export const LIGHT: Record<ColorToken, string> = {
  primary: '#1867C0',
  primaryDarken1: '#14549E',
  primaryLighten1: '#4A8AD4',
  primaryContrast: '#FFFFFF',
  secondary: '#5CBBF6',
  success: '#2E7D32',
  warning: '#F57C00',
  error: '#D32F2F',
  info: '#0288D1',
  background: '#F4F5F7',
  surface: '#FFFFFF',
  surfaceVariant: '#F5F6F8',
  outline: '#DADCE0',
  outlineVariant: '#EEF0F2',
  onSurface: '#1F1F1F',
  onSurfaceVariant: '#5F6368',
  onSurfaceDisabled: '#9AA0A6',
};

/** 深色主题色板 */
export const DARK: Record<ColorToken, string> = {
  primary: '#2196F3',
  primaryDarken1: '#1976D2',
  primaryLighten1: '#64B5F6',
  primaryContrast: '#0B1016',
  secondary: '#424242',
  success: '#4CAF50',
  warning: '#FB8C00',
  error: '#EF5350',
  info: '#26C6DA',
  background: '#121212',
  surface: '#1E1E1E',
  surfaceVariant: '#2A2A2A',
  outline: '#424242',
  outlineVariant: '#333333',
  onSurface: '#E8EAED',
  onSurfaceVariant: '#A8ADB4',
  onSurfaceDisabled: '#6B7075',
};

/** 间距（4px 阶梯） */
export const SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/** 圆角 */
export const RADIUS = { sm: 2, md: 4, lg: 8, pill: 16 } as const;

/** 密度（像素） */
export const DENSITY = {
  appBar: 56,
  button: 36,
  buttonSm: 32,
  field: 40,
  tableRow: 44,
  drawer: 256,
  drawerRail: 72,
} as const;

/** 动效 */
export const MOTION = '180ms cubic-bezier(0.4, 0, 0.2, 1)';

/** 字号阶梯 */
export const FONT_SIZE = { pageTitle: 20, cardTitle: 16, body: 14, table: 13, caption: 12 } as const;

/** 字体族 */
export const FONT_SANS =
  'Roboto, "PingFang SC", "Microsoft YaHei", system-ui, -apple-system, "Segoe UI", sans-serif';

/** 等宽字体族（ID、账号、IP、JSON、代码） */
export const FONT_MONO = '"Roboto Mono", ui-monospace, Consolas, "Courier New", monospace';

/** 令牌名 → CSS 变量名 */
const CSS_VAR: Record<ColorToken, string> = {
  primary: '--cube-primary',
  primaryDarken1: '--cube-primary-darken-1',
  primaryLighten1: '--cube-primary-lighten-1',
  primaryContrast: '--cube-primary-contrast',
  secondary: '--cube-secondary',
  success: '--cube-success',
  warning: '--cube-warning',
  error: '--cube-error',
  info: '--cube-info',
  background: '--cube-background',
  surface: '--cube-surface',
  surfaceVariant: '--cube-surface-variant',
  outline: '--cube-outline',
  outlineVariant: '--cube-outline-variant',
  onSurface: '--cube-on-surface',
  onSurfaceVariant: '--cube-on-surface-variant',
  onSurfaceDisabled: '--cube-on-surface-disabled',
};

/** 主题色 → Vuetify 主题 colors（Vuetify 4 MD3 需要 surface/background/on-surface 等） */
export function toVuetifyColors(palette: Record<ColorToken, string>): Record<string, string> {
  return {
    background: palette.background,
    surface: palette.surface,
    'surface-variant': palette.surfaceVariant,
    'surface-bright': palette.surface,
    'surface-light': palette.surfaceVariant,
    'surface-dark': palette.surfaceVariant,
    primary: palette.primary,
    'primary-darken-1': palette.primaryDarken1,
    'primary-lighten-1': palette.primaryLighten1,
    secondary: palette.secondary,
    success: palette.success,
    warning: palette.warning,
    error: palette.error,
    info: palette.info,
    outline: palette.outline,
    'on-surface': palette.onSurface,
    'on-surface-variant': palette.onSurfaceVariant,
  };
}

/**
 * 把设计令牌写入根元素 CSS 变量。
 *
 * @param dark 是否深色主题
 * @param target 目标元素，默认 document.documentElement（非浏览器环境自动跳过）
 */
export function applyDesignTokens(dark: boolean, target?: HTMLElement | null): void {
  const el = target ?? (typeof document !== 'undefined' ? document.documentElement : null);
  if (!el) return;
  const palette = dark ? DARK : LIGHT;
  for (const [token, value] of Object.entries(palette)) {
    el.style.setProperty(CSS_VAR[token as ColorToken], value);
  }
  el.style.setProperty('--cube-sp-1', `${SPACING.xs}px`);
  el.style.setProperty('--cube-sp-2', `${SPACING.sm}px`);
  el.style.setProperty('--cube-sp-3', `${SPACING.md}px`);
  el.style.setProperty('--cube-sp-4', `${SPACING.lg}px`);
  el.style.setProperty('--cube-sp-5', `${SPACING.xl}px`);
  el.style.setProperty('--cube-sp-6', `${SPACING.xxl}px`);
  el.style.setProperty('--cube-radius-sm', `${RADIUS.sm}px`);
  el.style.setProperty('--cube-radius', `${RADIUS.md}px`);
  el.style.setProperty('--cube-radius-lg', `${RADIUS.lg}px`);
  el.style.setProperty('--cube-radius-pill', `${RADIUS.pill}px`);
  el.style.setProperty('--cube-h-app-bar', `${DENSITY.appBar}px`);
  el.style.setProperty('--cube-h-btn', `${DENSITY.button}px`);
  el.style.setProperty('--cube-h-btn-sm', `${DENSITY.buttonSm}px`);
  el.style.setProperty('--cube-h-field', `${DENSITY.field}px`);
  el.style.setProperty('--cube-h-table-row', `${DENSITY.tableRow}px`);
  el.style.setProperty('--cube-w-drawer', `${DENSITY.drawer}px`);
  el.style.setProperty('--cube-w-drawer-rail', `${DENSITY.drawerRail}px`);
  el.style.setProperty('--cube-motion', MOTION);
  el.style.setProperty('--cube-font-sans', FONT_SANS);
  el.style.setProperty('--cube-font-mono', FONT_MONO);
  el.style.setProperty('--cube-fs-page-title', `${FONT_SIZE.pageTitle}px`);
  el.style.setProperty('--cube-fs-card-title', `${FONT_SIZE.cardTitle}px`);
  el.style.setProperty('--cube-fs-body', `${FONT_SIZE.body}px`);
  el.style.setProperty('--cube-fs-table', `${FONT_SIZE.table}px`);
  el.style.setProperty('--cube-fs-caption', `${FONT_SIZE.caption}px`);
  el.dataset.cubeTheme = dark ? 'dark' : 'light';
}
