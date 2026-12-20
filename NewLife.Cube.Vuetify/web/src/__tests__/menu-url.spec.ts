import { describe, expect, it } from 'vitest';
import { normalizeMenuUrl } from '@/utils/menu';

describe('normalizeMenuUrl', () => {
  it('兼容历史 ~/ 与 /~/ 根路径前缀', () => {
    expect(normalizeMenuUrl('~/Admin/User')).toBe('/Admin/User');
    expect(normalizeMenuUrl('/~/Admin/Log')).toBe('/Admin/Log');
  });

  it('补齐前导斜杠并保留查询串与片段', () => {
    expect(normalizeMenuUrl('Admin/Log?tab=list#latest')).toBe('/Admin/Log?tab=list#latest');
    expect(normalizeMenuUrl('/Admin/User/')).toBe('/Admin/User');
    expect(normalizeMenuUrl('/Admin//User')).toBe('/Admin/User');
  });

  it('站外地址、空值与快捷入口根标记保持原样', () => {
    expect(normalizeMenuUrl('https://example.com/a/')).toBe('https://example.com/a/');
    expect(normalizeMenuUrl('//cdn.example.com/x')).toBe('//cdn.example.com/x');
    expect(normalizeMenuUrl('~')).toBe('~');
    expect(normalizeMenuUrl('  ')).toBe('');
    expect(normalizeMenuUrl(undefined)).toBe('');
  });
});
