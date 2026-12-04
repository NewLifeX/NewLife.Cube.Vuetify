/**
 * 界面语言偏好（B-07 / J-01）。
 *
 * 服务端按 `Accept-Language` 解析请求语言（菜单、元数据与运行时消息随语言变化），
 * 选择结果写入 localStorage 并由 API 客户端统一附加请求头；
 * 同时驱动前端词表（`@/i18n`）与 `<html lang/dir>`。
 */
import { LOCALES, normalizeLocale, setLocale } from '@/i18n';

const STORAGE_KEY = 'cube.vuetify.lang';

/** 语言选项（代码 + 原生名称） */
export interface LanguageOption {
  name: string;
  nativeName: string;
}

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** 读取已保存的语言；未设置返回空串 */
export function loadLanguage(): string {
  const store = storage();
  if (!store) return '';
  try {
    return store.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

/** 保存语言偏好，并同步前端词表与文档方向 */
export function saveLanguage(language: string): void {
  const store = storage();
  const value = (language ?? '').trim();
  try {
    if (!store) {
      // 无存储环境（单测/SSR）也要把词表切过去
      setLocale(value);
      return;
    }
    if (value) store.setItem(STORAGE_KEY, value);
    else store.removeItem(STORAGE_KEY);
    setLocale(value);
  } catch {
    /* ignore */
  }
}

/** 附加到 API 请求的语言头；未选择时返回空对象（交给浏览器 Accept-Language） */
export function languageHeaders(): Record<string, string> {
  const language = loadLanguage();
  return language ? { 'Accept-Language': language } : {};
}

/**
 * 合并「服务端支持的语言」与内置语言表，作为切换器选项。
 *
 * @param serverOptions 服务端 `Site.language.options`
 * @returns 去重后的语言选项
 */
export function languageOptions(serverOptions?: LanguageOption[] | null): LanguageOption[] {
  const merged = new Map<string, LanguageOption>();
  for (const item of serverOptions ?? []) {
    if (!item?.name) continue;
    const code = normalizeLocale(item.name);
    merged.set(code, { name: code, nativeName: item.nativeName || item.name });
  }
  for (const item of LOCALES) {
    if (!merged.has(item.code)) merged.set(item.code, { name: item.code, nativeName: item.nativeName });
  }
  return Array.from(merged.values());
}
