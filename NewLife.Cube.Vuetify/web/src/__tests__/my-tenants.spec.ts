import { afterEach, describe, expect, it } from 'vitest';
import { ApiError } from '@newlifex/cube';
import { setLocale } from '@/i18n';
import {
  buildSwitchTenantRequest,
  canReturnToAdminConsole,
  canSwitchMembership,
  buildSwitcherOptions,
  formatJoinTime,
  isCurrentMembership,
  isMembershipEnabled,
  isSwitchSuccess,
  isUnauthorizedError,
  membershipDisabledReasonKey,
  membershipLabel,
  membershipStatusKey,
  normalizeMembership,
  normalizeMembershipResult,
  resolveCurrentTenant,
  TenantResponseError,
  tenantErrorMessage,
} from '@/utils/myTenants';

afterEach(() => setLocale('zh-CN'));

function item(overrides: Record<string, unknown> = {}) {
  return normalizeMembership({ tenantId: 1, enable: true, tenantEnable: true, isCurrent: false, canSwitch: true, ...overrides })!;
}

describe('租户成员关系归一化', () => {
  const valid = (overrides: Record<string, unknown> = {}) => ({ tenantId: 1, enable: true, tenantEnable: true, isCurrent: false, canSwitch: true, ...overrides });

  it('兼容 PascalCase 字段', () => {
    const result = normalizeMembershipResult({
      EnableTenant: true,
      CurrentTenantId: 2,
      IsSystemAdmin: false,
      Items: [{ TenantId: 2, Code: 'b', Name: '乙', Enable: true, TenantEnable: true, RoleNames: '管理员', IsCurrent: true, CanSwitch: true }],
    })!;
    expect(result.enableTenant).toBe(true);
    expect(result.currentTenantId).toBe(2);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({ tenantId: 2, code: 'b', name: '乙', roleNames: '管理员', isCurrent: true, canSwitch: true });
  });

  it('超过 10 条成员关系全部保留，不做分页截断', () => {
    const items = Array.from({ length: 13 }, (_, index) => valid({ tenantId: index + 1, name: `T${index + 1}` }));
    expect(normalizeMembershipResult({ enableTenant: true, currentTenantId: 1, isSystemAdmin: false, items })!.items.map((row) => row.tenantId)).toEqual(items.map((row) => row.tenantId));
  });

  it('未开启多租户的有效响应（items 为空数组）可被识别', () => {
    expect(normalizeMembershipResult({ enableTenant: false, currentTenantId: 0, isSystemAdmin: false, items: [] })).toEqual({ enableTenant: false, currentTenantId: 0, isSystemAdmin: false, items: [] });
  });

  it('无效响应一律返回 null，不当作"暂无租户"或"未开启多租户"', () => {
    const ok = { enableTenant: true, currentTenantId: 1, isSystemAdmin: false, items: [valid()] };
    expect(normalizeMembershipResult(ok)).not.toBeNull();
    for (const bad of [
      null,
      undefined,
      '',
      '<html>bad gateway</html>',
      [],
      {},
      { ...ok, items: undefined },
      { ...ok, items: null },
      { ...ok, items: {} },
      { ...ok, enableTenant: undefined },
      { ...ok, enableTenant: 'true' },
      { ...ok, isSystemAdmin: undefined },
      { ...ok, isSystemAdmin: 1 },
      { ...ok, currentTenantId: undefined },
      { ...ok, currentTenantId: '1' },
      { ...ok, currentTenantId: -1 },
      { ...ok, items: [valid({ tenantId: 0 })] },
      { ...ok, items: [valid({ tenantId: '3' })] },
      { ...ok, items: [valid({ enable: undefined })] },
      { ...ok, items: [valid({ canSwitch: 'true' })] },
      { ...ok, items: [valid(), null] },
      { ...ok, items: [valid(), 'x'] },
    ]) {
      expect(normalizeMembershipResult(bad)).toBeNull();
    }
  });
});

describe('切换响应判定', () => {
  it('只有 code===0 且 data===true 才算成功', () => {
    expect(isSwitchSuccess({ code: 0, data: true })).toBe(true);
    for (const bad of [undefined, null, '', '<html></html>', 0, [], {}, { code: 0 }, { code: 0, data: false }, { code: 0, data: 'true' }, { code: 0, data: 1 }, { data: true }, { code: 500, data: true }, { code: '0', data: true }]) {
      expect(isSwitchSuccess(bad)).toBe(false);
    }
  });

  it('响应无效错误给出自身消息，解析类异常使用兜底文案', () => {
    expect(tenantErrorMessage(new TenantResponseError('切换未生效'), '兜底')).toBe('切换未生效');
    expect(tenantErrorMessage(new TypeError("Cannot read properties of null (reading 'code')"), '兜底')).toBe('兜底');
  });
});

describe('状态与切换判定', () => {
  it('租户停用优先于成员停用，并给出停用原因', () => {
    expect(membershipStatusKey(item())).toBe('启用');
    expect(membershipStatusKey(item({ enable: false }))).toBe('成员已停用');
    expect(membershipStatusKey(item({ tenantEnable: false, enable: false }))).toBe('租户已停用');
    expect(membershipDisabledReasonKey(item())).toBe('');
    expect(membershipDisabledReasonKey(item({ enable: false }))).toBe('你在该租户的成员关系已被停用');
    expect(membershipDisabledReasonKey(item({ tenantEnable: false }))).toBe('租户已被停用，无法进入该租户');
    expect(isMembershipEnabled(item({ enable: false }))).toBe(false);
  });

  it('canSwitch 以后端为准：管理员停用成员关系仍可切换，当前租户与后端禁止项不可切换', () => {
    expect(canSwitchMembership(item({ enable: false, canSwitch: true }), 9)).toBe(true);
    expect(canSwitchMembership(item({ canSwitch: false }), 9)).toBe(false);
    expect(canSwitchMembership(item({ canSwitch: true, isCurrent: true }), 9)).toBe(false);
    expect(canSwitchMembership(item({ tenantId: 9, canSwitch: true }), 9)).toBe(false);
  });

  it('当前租户优先用后端 isCurrent，其次比较编号', () => {
    expect(isCurrentMembership(item({ isCurrent: true }), 0)).toBe(true);
    expect(isCurrentMembership(item({ tenantId: 5 }), 5)).toBe(true);
    expect(isCurrentMembership(item({ tenantId: 5 }), 0)).toBe(false);
  });

  it('管理员只有不在管理后台时才显示返回入口', () => {
    const base = { enableTenant: true, isSystemAdmin: true, items: [] };
    expect(canReturnToAdminConsole({ ...base, currentTenantId: 3 })).toBe(true);
    expect(canReturnToAdminConsole({ ...base, currentTenantId: 0 })).toBe(false);
    expect(canReturnToAdminConsole({ ...base, isSystemAdmin: false, currentTenantId: 3 })).toBe(false);
    expect(canReturnToAdminConsole({ ...base, enableTenant: false, currentTenantId: 3 })).toBe(false);
  });
});

describe('当前租户展示', () => {
  const result = (currentTenantId: number, items = [item({ tenantId: 1, name: '一号' })]) => ({ enableTenant: true, isSystemAdmin: true, currentTenantId, items });

  it('成员关系命中时用成员关系名称', () => {
    expect(resolveCurrentTenant(result(1), { tenantId: 1, tenantName: '别名' })).toMatchObject({ name: '一号', isAdminConsole: false });
  });

  it('管理员进入非成员租户时回退 /Auth/Info 的租户名', () => {
    expect(resolveCurrentTenant(result(99), { tenantId: 99, tenantName: '非成员租户', tenantCode: 'ext' })).toMatchObject({ name: '非成员租户', code: 'ext' });
    expect(resolveCurrentTenant(result(99), { tenantId: 99, tenantCode: 'ext' }).name).toBe('ext');
    expect(resolveCurrentTenant(result(99), null).name).toBe('#99');
  });

  it('租户编号为 0 表示管理后台', () => {
    expect(resolveCurrentTenant(result(0), { tenantId: 0 }).isAdminConsole).toBe(true);
  });

  it('名称缺失依次回退编码与编号', () => {
    expect(membershipLabel(item({ name: undefined, code: 'c' }))).toBe('c');
    expect(membershipLabel(item({ name: undefined, code: undefined, tenantId: 7 }))).toBe('#7');
  });

  it('未填写的加入时间显示占位符', () => {
    expect(formatJoinTime('0001-01-01T00:00:00')).toBe('-');
    expect(formatJoinTime(undefined)).toBe('-');
    expect(formatJoinTime('2026-01-05T08:30:00.123')).toBe('2026-01-05 08:30:00');
  });
});

describe('切换请求', () => {
  it('tenantId 走查询参数且不带请求体，并清空旧租户头', () => {
    const config = buildSwitchTenantRequest(7);
    expect(config).toEqual({ url: '/Auth/SwitchTenant', method: 'post', params: { tenantId: 7 }, headers: { 'X-Tenant': '', 'X-Tenant-Id': '' } });
    expect('data' in config).toBe(false);
  });

  it('0 是合法的管理后台值，必须原样下发', () => {
    expect(buildSwitchTenantRequest(0).params).toEqual({ tenantId: 0 });
  });

  it('非法租户编号直接拒绝', () => {
    expect(() => buildSwitchTenantRequest(-1)).toThrow(RangeError);
    expect(() => buildSwitchTenantRequest(1.5)).toThrow(RangeError);
    expect(() => buildSwitchTenantRequest(Number.NaN)).toThrow(RangeError);
  });
});

describe('错误消息提取', () => {
  const http = (status: number, data: unknown) => Object.assign(new Error(`Request failed with status code ${status}`), { response: { status, data } });

  it('业务错误取 ApiError 消息', () => {
    expect(tenantErrorMessage(new ApiError({ code: 500, message: '无法切换到该租户', data: null }), '兜底')).toBe('无法切换到该租户');
  });

  it('HTTP 400/403/500 取响应体 message', () => {
    expect(tenantErrorMessage(http(400, { code: 400, message: '租户已停用，无法切换' }), '兜底')).toBe('租户已停用，无法切换');
    expect(tenantErrorMessage(http(403, { code: 403, message: '无权切换到该租户' }), '兜底')).toBe('无权切换到该租户');
    expect(tenantErrorMessage(http(500, { description: '服务器繁忙' }), '兜底')).toBe('服务器繁忙');
    expect(tenantErrorMessage(http(502, '网关超时'), '兜底')).toBe('网关超时');
  });

  it('无可用消息时使用兜底文案，不泄露 axios 通用消息', () => {
    expect(tenantErrorMessage(http(500, {}), '兜底')).toBe('兜底');
    expect(tenantErrorMessage(http(502, '<html>bad gateway</html>'), '兜底')).toBe('兜底');
    expect(tenantErrorMessage(undefined, '兜底')).toBe('兜底');
  });

  it('网络错误给出统一提示', () => {
    expect(tenantErrorMessage(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK', request: {} }), '兜底')).toBe('网络连接已断开，请检查网络后重试');
    setLocale('en-US');
    expect(tenantErrorMessage(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK', request: {} }), '兜底')).toBe('Network connection lost. Check your connection and retry.');
  });

  it('401 由全局行为处理：HTTP 401 与业务码 401/4001 都识别为未授权', () => {
    expect(isUnauthorizedError(http(401, { code: 401 }))).toBe(true);
    expect(isUnauthorizedError(new ApiError({ code: 4001, message: 'x', data: null }))).toBe(true);
    expect(isUnauthorizedError(new ApiError({ code: 401, message: 'x', data: null }))).toBe(true);
    expect(isUnauthorizedError(http(403, {}))).toBe(false);
    expect(isUnauthorizedError(new ApiError({ code: 500, message: 'x', data: null }))).toBe(false);
  });

  it('字符串形式的业务码不属于全局未授权跳转，页内必须显示错误', () => {
    const stringCode = new ApiError({ code: '401' as unknown as number, message: '登录已过期', data: null });
    expect(isUnauthorizedError(stringCode)).toBe(false);
    expect(tenantErrorMessage(stringCode, '兜底')).toBe('登录已过期');
  });
});

describe('顶栏切换器条目', () => {
  const tenants = [
    { id: 1, code: 't1', name: '一' },
    { id: 2, code: 't2', name: '二' },
  ];
  const base = { enableTenant: true, isSystemAdmin: false, tenantId: 1 };

  it('未开启多租户不显示', () => {
    expect(buildSwitcherOptions({ ...base, enableTenant: false, tenants })).toEqual([]);
    expect(buildSwitcherOptions(null)).toEqual([]);
  });

  it('普通用户 tenants 为空或只有当前项时隐藏，有其它目标时显示', () => {
    expect(buildSwitcherOptions({ ...base, tenants: [] })).toEqual([]);
    expect(buildSwitcherOptions({ ...base, tenants: undefined })).toEqual([]);
    expect(buildSwitcherOptions({ ...base, tenants: [tenants[0]] })).toEqual([]);
    expect(buildSwitcherOptions({ ...base, tenants })).toEqual(tenants);
    expect(buildSwitcherOptions({ ...base, tenantId: 0, tenants: [tenants[0]] })).toEqual([tenants[0]]);
  });

  it('管理员在租户内始终保留返回 0；在管理后台且无租户时隐藏', () => {
    const inTenant = buildSwitcherOptions({ ...base, isSystemAdmin: true, tenants: [tenants[0]] });
    expect(inTenant.map((item) => item.id)).toEqual([0, 1]);
    expect(buildSwitcherOptions({ ...base, isSystemAdmin: true, tenants: [] }).map((item) => item.id)).toEqual([0]);
    expect(buildSwitcherOptions({ ...base, isSystemAdmin: true, tenantId: 0, tenants: [] })).toEqual([]);
    expect(buildSwitcherOptions({ ...base, isSystemAdmin: true, tenantId: 0, tenants }).map((item) => item.id)).toEqual([0, 1, 2]);
  });
});
