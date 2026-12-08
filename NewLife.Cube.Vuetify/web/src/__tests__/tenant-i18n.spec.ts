import { afterEach, describe, expect, it } from 'vitest';
import tenantsVue from '@/views/account/tenants.vue?raw';
import myTenantsSource from '@/utils/myTenants.ts?raw';
import tenantApiSource from '@/utils/tenantApi.ts?raw';
import tenantScopeSource from '@/utils/tenantScope.ts?raw';
import { hasTranslation, setLocale, t } from '@/i18n';

afterEach(() => setLocale('zh-CN'));

/** 提取源码里 t('…') 的字面量词条键 */
function keysOf(source: string): string[] {
  const keys = new Set<string>();
  for (const match of source.matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)) keys.add(match[1].replace(/\\'/g, "'"));
  return [...keys];
}

describe('我的租户页词条', () => {
  it('页面用到的全部词条（含表头）都有 en-US 译文', () => {
    const keys = [
      ...keysOf(tenantsVue),
      ...keysOf(myTenantsSource),
      ...keysOf(tenantApiSource),
      ...keysOf(tenantScopeSource),
      // 由 t(membershipStatusKey(...)) 间接使用的状态与停用原因词条
      '启用',
      '成员已停用',
      '租户已停用',
      '租户已被停用，无法进入该租户',
      '你在该租户的成员关系已被停用',
    ];
    expect(keys.length).toBeGreaterThan(20);
    const missing = keys.filter((key) => !hasTranslation(key));
    expect(missing).toEqual([]);
  });

  it('表头与状态词条在 en-US 下译成英文', () => {
    setLocale('en-US');
    expect(['名称', '租户编码', '角色', '状态', '加入时间', '操作'].map((key) => t(key))).toEqual(['Name', 'Tenant code', 'Roles', 'Status', 'Joined at', 'Actions']);
  });

  it('只有 zh-CN/en-US 词表：其它语言回退到 zh-CN 源文，不显示词条键', () => {
    for (const locale of ['zh-TW', 'ja-JP', 'de-DE', 'ar-SA']) {
      setLocale(locale);
      expect(t('加入时间')).toBe('加入时间');
      expect(t('租户已停用')).toBe('租户已停用');
    }
  });
});
