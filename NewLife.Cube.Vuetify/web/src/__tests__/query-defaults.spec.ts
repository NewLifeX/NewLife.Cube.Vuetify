import { describe, expect, it } from 'vitest';
import { buildQueryDefaults, shouldApplyQueryDefaults } from '@/utils/queryDefaults';

describe('新增表单查询参数预填（SPA-63r）', () => {
  it('只预填表单里真实存在的字段，名字大小写不敏感', () => {
    expect(buildQueryDefaults(['TenantId', 'UserId'], { tenantId: '5' })).toEqual({ TenantId: '5' });
    expect(buildQueryDefaults(['tenantId'], { TenantId: '5' })).toEqual({ tenantId: '5' });
    // URL 上的无关参数不进入模型
    expect(buildQueryDefaults(['TenantId'], { tenantId: '5', foo: 'bar' })).toEqual({ TenantId: '5' });
  });

  it('数组取逗号串，空值与空串跳过', () => {
    expect(buildQueryDefaults(['RoleIds'], { RoleIds: ['1', '2'] })).toEqual({ RoleIds: '1,2' });
    expect(buildQueryDefaults(['TenantId', 'UserId'], { tenantId: '', userId: null })).toEqual({});
    expect(buildQueryDefaults(['TenantId'], null)).toEqual({});
    // 空白串裁剪后为空，不写入
    expect(buildQueryDefaults(['TenantId'], { tenantId: '   ' })).toEqual({ TenantId: '' });
  });

  it('只有新增表单才从 URL 取初值', () => {
    expect(shouldApplyQueryDefaults(false, true)).toBe(true);
    expect(shouldApplyQueryDefaults(true, true)).toBe(false);
    expect(shouldApplyQueryDefaults(false, false)).toBe(false);
  });
});
