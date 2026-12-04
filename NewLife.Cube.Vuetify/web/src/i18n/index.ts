/**
 * 界面词表与语言方向（J-01）。
 *
 * 设计要点：
 * - **以简体中文源文为词条键**：`t('登录')`。缺失词条时原样返回源文，
 *   因此未翻译的新文案不会退化成 key，界面始终可读。
 * - 词表只放**界面文案**；菜单、实体名、字段名、列头、描述与枚举始终由后端按
 *   `Accept-Language` 下发，前端不翻译业务数据。
 * - 语言选择写入 localStorage，同时同步 `<html lang>`、`<html dir>` 与请求头
 *   `Accept-Language`（见 `utils/language.ts`）。
 * - `t` 内部读取响应式 `locale`，模板中的调用会随语言切换自动刷新。
 */
import { computed, ref } from 'vue';
import { EN_US } from './en-US';

/** 支持的语言代码 → 原生名称 */
export const LOCALES: Array<{ code: string; nativeName: string }> = [
  { code: 'zh-CN', nativeName: '简体中文' },
  { code: 'zh-TW', nativeName: '繁體中文' },
  { code: 'en-US', nativeName: 'English' },
  { code: 'ja-JP', nativeName: '日本語' },
  { code: 'ko-KR', nativeName: '한국어' },
  { code: 'de-DE', nativeName: 'Deutsch' },
  { code: 'fr-FR', nativeName: 'Français' },
  { code: 'es-ES', nativeName: 'Español' },
  { code: 'pt-PT', nativeName: 'Português' },
  { code: 'ru-RU', nativeName: 'Русский' },
  { code: 'ar-SA', nativeName: 'العربية' },
];

/** 从右向左书写的语言 */
const RTL_LANGUAGES = new Set(['ar', 'he', 'fa', 'ur', 'yi', 'dv', 'ps', 'sd', 'ug']);

/** 语言别名（繁体/简体变体） */
const LOCALE_ALIASES: Record<string, string> = {
  'zh-hant': 'zh-TW',
  'zh-hk': 'zh-TW',
  'zh-mo': 'zh-TW',
  'zh-hans': 'zh-CN',
  'zh-sg': 'zh-CN',
  'en-gb': 'en-US',
};

/** 语言代码归一：en → en-US、zh → zh-CN，保留大小写主次结构 */
export function normalizeLocale(input?: string): string {
  const text = (input ?? '').trim();
  if (!text) return '';
  const lower = text.toLowerCase().replace(/_/g, '-');
  const exact = LOCALES.find((item) => item.code.toLowerCase() === lower);
  if (exact) return exact.code;
  if (LOCALE_ALIASES[lower]) return LOCALE_ALIASES[lower];
  const [lang, region] = lower.split('-');
  if (region) {
    const hit = LOCALES.find((item) => item.code.toLowerCase().startsWith(`${lang}-`));
    if (hit) return hit.code;
  }
  const byLang = LOCALES.find((item) => item.code.toLowerCase().split('-')[0] === lang);
  return byLang?.code ?? text;
}

/** 是否从右向左 */
export function isRtl(locale?: string): boolean {
  const lang = (locale ?? '').trim().toLowerCase().split(/[-_]/)[0];
  return RTL_LANGUAGES.has(lang);
}

/** 词表：语言代码 → 源文 → 译文 */
const DICTIONARIES: Record<string, Record<string, string>> = {
  'en-US': EN_US,
};

/** 当前界面语言（响应式，切换后所有 `t()` 立即刷新） */
export const locale = ref('zh-CN');

/** 当前是否为 RTL 布局 */
export const direction = computed<'ltr' | 'rtl'>(() => (isRtl(locale.value) ? 'rtl' : 'ltr'));

/**
 * 设置界面语言，并同步 `<html lang/dir>`。
 *
 * @param value 语言代码；空串表示跟随系统
 */
export function setLocale(value: string): void {
  const next = normalizeLocale(value) || normalizeLocale(systemLocale());
  locale.value = next || 'zh-CN';
  applyDocumentLocale();
}

/** 浏览器首选语言（无法读取时回退 zh-CN） */
export function systemLocale(): string {
  try {
    return typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'zh-CN';
  } catch {
    return 'zh-CN';
  }
}

/** 同步 `<html lang>` 与 `dir` */
export function applyDocumentLocale(): void {
  if (typeof document === 'undefined') return;
  const el = document.documentElement;
  el.lang = locale.value;
  el.dir = isRtl(locale.value) ? 'rtl' : 'ltr';
}

/**
 * 翻译界面文案。
 *
 * @param source 简体中文源文（同时作为词条键）
 * @param params 占位符参数，替换 `{name}` 形式
 * @returns 译文；缺失时返回源文
 */
export function t(source: string, params?: Record<string, unknown>): string {
  const text = source ?? '';
  const dict = DICTIONARIES[locale.value];
  let value = dict?.[text] ?? text;
  if (params) {
    value = value.replace(/\{(\w+)\}/g, (match, key: string) =>
      key in params ? String(params[key] ?? '') : match,
    );
  }
  return value;
}

/** 词条是否已翻译（用于自检/单测） */
export function hasTranslation(source: string, lang = 'en-US'): boolean {
  return !!DICTIONARIES[lang]?.[source];
}

/** 词表语言列表（供自检） */
export function dictionaryLocales(): string[] {
  return Object.keys(DICTIONARIES);
}
