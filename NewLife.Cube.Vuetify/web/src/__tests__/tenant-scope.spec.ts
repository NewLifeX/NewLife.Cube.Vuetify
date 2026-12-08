import { afterEach, describe, expect, it } from 'vitest';
import {
  applyPageRequestScope,
  clearPageRequestScope,
  clearTenantIdentityLookup,
  findTenantHeaderConflict,
  getPageRequestScope,
  hasMemberBusinessCondition,
  isPageRequest,
  isTenantUserPath,
  normalizePagePath,
  normalizeTenantId,
  PageScopeGuard,
  pickMemberBusinessParams,
  scopeRequestConfig,
  setPageRequestScope,
  setTenantIdentityLookup,
  stripTenantParams,
  TenantScopeConflictError,
  withMemberTenant,
  type ScopedRequestConfig,
} from '@/utils/tenantScope';

afterEach(() => clearPageRequestScope());

describe('成员页路径判定', () => {
  it('忽略大小写、结尾斜杠、/api 前缀与查询串', () => {
    for (const path of ['/Admin/TenantUser', '/admin/tenantuser', '/ADMIN/TENANTUSER/', '/api/Admin/TenantUser?tenantId=5', 'http://x.test/api/admin/TenantUser/']) {
      expect(isTenantUserPath(path)).toBe(true);
    }
    expect(isTenantUserPath('/Admin/Tenant')).toBe(false);
    expect(isTenantUserPath('/Admin/TenantUserLog')).toBe(false);
    expect(isTenantUserPath('')).toBe(false);
    expect(normalizePagePath('Admin/User/')).toBe('/Admin/User');
  });

  it('请求属于页面本身或其子路径，不误伤前缀相同的其他页', () => {
    expect(isPageRequest('/api/Admin/TenantUser', '/Admin/TenantUser')).toBe(true);
    expect(isPageRequest('/api/admin/tenantuser/meta', '/Admin/TenantUser')).toBe(true);
    expect(isPageRequest('/api/Admin/TenantUser/101?x=1', '/Admin/TenantUser')).toBe(true);
    expect(isPageRequest('/api/Admin/TenantUserLog', '/Admin/TenantUser')).toBe(false);
    expect(isPageRequest('/Cube/UserSearch', '/Admin/TenantUser')).toBe(false);
  });
});

describe('路由租户归一化', () => {
  it('只接受正整数', () => {
    expect(normalizeTenantId('5')).toBe(5);
    expect(normalizeTenantId(' 12 ')).toBe(12);
    for (const bad of [undefined, null, '', '0', '-1', '1.5', 'abc', '5abc', '9007199254740993', {}]) expect(normalizeTenantId(bad)).toBe(0);
  });

  it('数组仅在全部指向同一租户时有效，歧义视为未提供', () => {
    expect(normalizeTenantId(['5'])).toBe(5);
    expect(normalizeTenantId(['5', '5'])).toBe(5);
    expect(normalizeTenantId(['5', '6'])).toBe(0);
    expect(normalizeTenantId([])).toBe(0);
    expect(normalizeTenantId(['5', 'x'])).toBe(0);
  });
});

describe('成员页参数', () => {
  it('先剔除所有大小写变体的 TenantId，再只写入唯一的路由 tenantId', () => {
    const params = withMemberTenant({ TenantId: 9, tenantid: 8, TENANTID: 7, tenantId: 6, Name: 'a', roleId: 2 }, 5);
    expect(params).toEqual({ Name: 'a', roleId: 2, tenantId: 5 });
    expect(Object.keys(params).filter((key) => key.toLowerCase() === 'tenantid')).toEqual(['tenantId']);
  });

  it('没有有效路由租户时只剔除，不写入', () => {
    expect(withMemberTenant({ TenantId: 9, q: 'x' }, 0)).toEqual({ q: 'x' });
    expect(stripTenantParams({ tenantId: 1, A: 2 })).toEqual({ A: 2 });
  });

  it('不修改入参', () => {
    const input = { TenantId: 9 };
    withMemberTenant(input, 5);
    expect(input).toEqual({ TenantId: 9 });
  });

  it('删除全部的业务条件只认后端 Search 识别的白名单，部门等未识别字段不算', () => {
    expect(hasMemberBusinessCondition({})).toBe(false);
    expect(hasMemberBusinessCondition({ TenantId: 9 })).toBe(false);
    expect(hasMemberBusinessCondition({ tenantid: 9, TENANTID: 1 })).toBe(false);
    expect(hasMemberBusinessCondition({ tenantId: 5, pageIndex: 2, pageSize: 50, sort: 'Id', desc: true })).toBe(false);
    expect(hasMemberBusinessCondition({ tenantId: 5, DepartmentId: 3 })).toBe(false);
    expect(hasMemberBusinessCondition({ DepartmentId: 3, Remark: 'x', Name: 'y' })).toBe(false);
    for (const key of ['userId', 'UserId', 'roleId', 'RoleId', 'enable', 'Enable', 'dtStart', 'dtEnd', 'q', 'Q']) {
      expect(hasMemberBusinessCondition({ tenantId: 5, [key]: 1 })).toBe(true);
    }
    expect(hasMemberBusinessCondition({ DepartmentId: 3, q: 'abc' })).toBe(true);
  });

  it('删除全部只发送白名单条件，部门等字段被剔除', () => {
    expect(pickMemberBusinessParams({ q: 'a', DepartmentId: 3, TenantId: 9, pageIndex: 2, sort: 'Id', Enable: true })).toEqual({ q: 'a', Enable: true });
    expect(withMemberTenant(pickMemberBusinessParams({ DepartmentId: 3, roleId: 2 }), 5)).toEqual({ roleId: 2, tenantId: 5 });
  });
});

describe('请求钩子', () => {
  const memberScope = { path: '/admin/tenantuser', tenantId: 5 };

  it('成员页请求：剔除 params 与地址里的 TenantId 变体，只留一个路由租户', () => {
    setPageRequestScope(memberScope);
    const config = applyPageRequestScope({ url: '/api/Admin/TenantUser/export?format=Excel&TenantId=9&tenantid=8', params: { TenantId: 9, q: 'a' } });
    expect(config.url).toBe('/api/Admin/TenantUser/export?format=Excel');
    expect(config.params).toEqual({ q: 'a', tenantId: 5 });
  });

  it('URLSearchParams 与空参数同样处理', () => {
    setPageRequestScope(memberScope);
    const search = applyPageRequestScope({ url: '/api/Admin/TenantUser', params: new URLSearchParams('TENANTID=9&q=a') }).params as URLSearchParams;
    expect(search.getAll('tenantId')).toEqual(['5']);
    expect(search.get('q')).toBe('a');
    expect(applyPageRequestScope<ScopedRequestConfig>({ url: '/api/Admin/TenantUser/101' }).params).toEqual({ tenantId: 5 });
  });

  it('子路径（meta、详情、导出）也带租户，其他页面与服务接口不受影响', () => {
    setPageRequestScope(memberScope);
    expect(applyPageRequestScope<ScopedRequestConfig>({ url: '/api/Admin/TenantUser/meta' }).params).toEqual({ tenantId: 5 });
    const other = { url: '/api/Admin/UserOnline', params: { TenantId: 9 } };
    expect(applyPageRequestScope(other).params).toEqual({ TenantId: 9 });
    expect(applyPageRequestScope({ url: '/Cube/UserSearch', params: { q: 'a' } }).params).toEqual({ q: 'a' });
    expect(applyPageRequestScope({ url: '/api/Admin/TenantUserLog', params: { TenantId: 9 } }).params).toEqual({ TenantId: 9 });
  });

  it('普通实体页作用域下 URL tenantId 与表单 TenantId 原样保留', () => {
    setPageRequestScope({ path: '/admin/useronline', tenantId: 0 });
    const config = applyPageRequestScope({ url: '/api/Admin/UserOnline', params: { TenantId: 9 } });
    expect(config.params).toEqual({ TenantId: 9 });
  });

  it('显式作用域优先于全局作用域：旧租户的操作不会改投新租户', () => {
    setPageRequestScope({ path: '/admin/tenantuser', tenantId: 6 });
    const config = applyPageRequestScope(scopeRequestConfig({ url: '/api/Admin/TenantUser', params: {} as Record<string, unknown> }, { path: '/admin/tenantuser', tenantId: 5 }));
    expect(config.params).toEqual({ tenantId: 5 });
    const none = applyPageRequestScope(scopeRequestConfig({ url: '/api/Admin/TenantUser', params: { TenantId: 9 } }, null));
    expect(none.params).toEqual({ TenantId: 9 });
  });

  it('清除作用域只清自己写入的，避免误清新页面', () => {
    const owner = {};
    setPageRequestScope(memberScope, owner);
    clearPageRequestScope({});
    expect(getPageRequestScope()).toEqual(memberScope);
    clearPageRequestScope(owner);
    expect(getPageRequestScope()).toBeNull();
  });
});

describe('租户头冲突（失败关闭）', () => {
  const memberScope = { path: '/admin/tenantuser', tenantId: 5 };

  afterEach(() => clearTenantIdentityLookup());

  it('没有租户头或头指向路由租户时放行', () => {
    setTenantIdentityLookup((id) => (id === 5 ? ['acme', '宏达'] : []));
    expect(findTenantHeaderConflict({}, 5)).toBeNull();
    expect(findTenantHeaderConflict({ 'X-Tenant': '' }, 5)).toBeNull();
    expect(findTenantHeaderConflict({ 'x-tenant': 'ACME' }, 5)).toBeNull();
    expect(findTenantHeaderConflict({ 'X-Tenant': '宏达' }, 5)).toBeNull();
    expect(findTenantHeaderConflict({ 'X-Tenant': '5' }, 5)).toBeNull();
    expect(findTenantHeaderConflict({ 'X-Tenant-Id': '5' }, 5)).toBeNull();
  });

  it('头指向别的租户，或无法证明指向路由租户时冲突', () => {
    setTenantIdentityLookup((id) => (id === 5 ? ['acme'] : []));
    expect(findTenantHeaderConflict({ 'X-Tenant': 'other' }, 5)).toBe('other');
    expect(findTenantHeaderConflict({ 'X-Tenant': 'acme' }, 6)).toBe('acme');
    expect(findTenantHeaderConflict({ 'X-Tenant-Id': '9' }, 5)).toBe('9');
    expect(findTenantHeaderConflict({ 'X-Tenant-Id': 'abc' }, 5)).toBe('abc');
    clearTenantIdentityLookup();
    expect(findTenantHeaderConflict({ 'X-Tenant': 'acme' }, 5)).toBe('acme');
  });

  it('兼容带 toJSON 的请求头对象', () => {
    expect(findTenantHeaderConflict({ toJSON: () => ({ 'X-Tenant': 'other' }) }, 5)).toBe('other');
  });

  it('成员页请求钩子冲突时抛错、不放行；一致或非成员页不受影响', () => {
    setTenantIdentityLookup((id) => (id === 5 ? ['acme'] : []));
    setPageRequestScope(memberScope);
    expect(() => applyPageRequestScope({ url: '/api/Admin/TenantUser', params: {}, headers: { 'X-Tenant': 'other' } } as ScopedRequestConfig & { headers: unknown })).toThrow(TenantScopeConflictError);
    expect(() => applyPageRequestScope({ url: '/api/Admin/TenantUser/101', headers: { 'X-Tenant-Id': '9' } } as ScopedRequestConfig & { headers: unknown })).toThrow(TenantScopeConflictError);
    const ok = applyPageRequestScope({ url: '/api/Admin/TenantUser', params: {}, headers: { 'X-Tenant': 'acme' } } as ScopedRequestConfig & { headers: unknown });
    expect(ok.params).toEqual({ tenantId: 5 });
    // 服务接口与其他页面不检查
    expect(() => applyPageRequestScope({ url: '/Auth/Info', headers: { 'X-Tenant': 'other' } } as ScopedRequestConfig & { headers: unknown })).not.toThrow();
    setPageRequestScope({ path: '/admin/useronline', tenantId: 0 });
    expect(() => applyPageRequestScope({ url: '/api/Admin/UserOnline', headers: { 'X-Tenant': 'other' } } as ScopedRequestConfig & { headers: unknown })).not.toThrow();
    // 成员页没有有效路由租户时无从比较，不拦截
    setPageRequestScope({ path: '/admin/tenantuser', tenantId: 0 });
    expect(() => applyPageRequestScope({ url: '/api/Admin/TenantUser', headers: { 'X-Tenant': 'other' } } as ScopedRequestConfig & { headers: unknown })).not.toThrow();
  });
});

describe('作用域守卫', () => {
  it('成员页换租户推进代数，A→B→A 后旧快照仍失效', () => {
    const guard = new PageScopeGuard();
    expect(guard.sync('/Admin/TenantUser', '5')).toBe(true);
    const a = guard.snapshot();
    expect(guard.isCurrent(a)).toBe(true);
    expect(guard.sync('/Admin/TenantUser', '6')).toBe(true);
    expect(guard.isCurrent(a)).toBe(false);
    expect(guard.sync('/Admin/TenantUser', '5')).toBe(true);
    expect(guard.snapshot().tenantId).toBe(5);
    expect(guard.isCurrent(a)).toBe(false);
  });

  it('同一租户重复同步不推进；混合大小写与结尾斜杠视为同一页面', () => {
    const guard = new PageScopeGuard();
    guard.sync('/Admin/TenantUser', '5');
    const token = guard.snapshot();
    expect(guard.sync('/admin/tenantuser/', ['5'])).toBe(false);
    expect(guard.isCurrent(token)).toBe(true);
  });

  it('普通实体页的 URL tenantId 变化不推进代数，在途请求不作废', () => {
    const guard = new PageScopeGuard();
    guard.sync('/Admin/UserOnline', '5');
    const token = guard.snapshot();
    expect(guard.sync('/Admin/UserOnline', '9')).toBe(false);
    expect(guard.tenantId).toBe(0);
    expect(guard.isMember).toBe(false);
    expect(guard.isCurrent(token)).toBe(true);
  });

  it('换页面或离页都会作废旧快照', () => {
    const guard = new PageScopeGuard();
    guard.sync('/Admin/TenantUser', '5');
    const token = guard.snapshot();
    expect(guard.sync('/Admin/User', undefined)).toBe(true);
    expect(guard.isCurrent(token)).toBe(false);
    const next = guard.snapshot();
    guard.invalidate();
    expect(guard.isCurrent(next)).toBe(false);
    expect(guard.requestScope()).toBeNull();
    expect(guard.isCurrent(null)).toBe(false);
  });

  it('成员页路由租户无效时按 0 处理且仍是成员页', () => {
    const guard = new PageScopeGuard();
    guard.sync('/Admin/TenantUser', 'abc');
    expect(guard.isMember).toBe(true);
    expect(guard.requestScope()).toEqual({ path: '/admin/tenantuser', tenantId: 0 });
  });
});
