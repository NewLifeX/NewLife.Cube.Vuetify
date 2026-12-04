import { afterEach, describe, expect, it } from 'vitest';
import { hasTranslation, isRtl, locale, normalizeLocale, setLocale, t } from '@/i18n';

afterEach(() => {
  setLocale('zh-CN');
});

describe('界面词表（J-01）', () => {
  it('中文源文缺失词条时原样返回', () => {
    setLocale('zh-CN');
    expect(t('登录')).toBe('登录');
    expect(t('不存在的词条')).toBe('不存在的词条');
  });

  it('en-US 命中词表并替换占位符', () => {
    setLocale('en-US');
    expect(t('登录')).toBe('Sign in');
    expect(t('共 {count} 条', { count: 3 })).toBe('3 items');
    expect(hasTranslation('登录')).toBe(true);
  });

  it('未翻译文案回退中文而不是显示 key', () => {
    setLocale('en-US');
    expect(t('未翻译的新文案')).toBe('未翻译的新文案');
  });

  it('语言代码归一与 RTL 判定', () => {
    expect(normalizeLocale('en')).toBe('en-US');
    expect(normalizeLocale('zh')).toBe('zh-CN');
    expect(normalizeLocale('zh-hant')).toBe('zh-TW');
    expect(isRtl('ar-SA')).toBe(true);
    expect(isRtl('en-US')).toBe(false);
  });

  it('切换语言更新当前 locale', () => {
    setLocale('en-us');
    expect(locale.value).toBe('en-US');
  });
});
