import { describe, expect, it } from 'vitest';
import { iconOptions, resolveIconName } from '@/utils/icons';

describe('图标映射', () => {
  it('mdi-* 名称原样保留', () => {
    expect(resolveIconName('mdi-home')).toBe('mdi-home');
    expect(resolveIconName('MDI-USER')).toBe('mdi-user');
  });

  it('FontAwesome 名称映射到 MDI', () => {
    expect(resolveIconName('fa-users')).toBe('mdi-account-group');
    expect(resolveIconName('fa-table')).toBe('mdi-table');
  });

  it('未知或空名称回退通用图标', () => {
    expect(resolveIconName('fa-unknown')).toBe('mdi-unknown');
    expect(resolveIconName('')).toBe('mdi-apps');
    expect(resolveIconName(undefined)).toBe('mdi-apps');
  });

  it('候选图标都可用', () => {
    const options = iconOptions();
    expect(options.length).toBeGreaterThan(0);
    for (const name of options) expect(name.startsWith('mdi-'), name).toBe(true);
  });
});
