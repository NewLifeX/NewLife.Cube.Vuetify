import { describe, expect, it } from 'vitest';
import {
  buildUserNavModel,
  parseUserId,
  resolveAccountKey,
  resolveTargetUserId,
  resolveUserListQuery,
  resolveUserRouteKey,
} from '@/utils/userNav';

const adminBase = {
  isSystemAdmin: true,
  currentUserId: 1,
  enableTenant: false,
};

describe('UserNav 目标编号解析', () => {
  it('只接受十进制正整数', () => {
    expect(parseUserId('10086')).toBe(10086);
    expect(parseUserId(' 42 ')).toBe(42);
    expect(parseUserId(7)).toBe(7);
    expect(parseUserId(['8', '9'])).toBe(8);

    for (const bad of ['0', '-1', '1.5', '1e3', '0x10', '12abc', '', ' ', 'NaN', null, undefined, {}, true, 0, -2, 1.5, Number.NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      expect(parseUserId(bad), `应拒绝 ${String(bad)}`).toBe(0);
    }
  });

  it('目标 id 优先级：路由参数 → userId → Id/id（仅 Detail/Edit）', () => {
    expect(resolveTargetUserId({ path: '/Admin/User/Detail/9', params: { id: '9' }, query: { userId: '7', Id: '5' } })).toBe(9);
    expect(resolveTargetUserId({ path: '/Admin/User/Edit/10', params: { id: '10' }, query: {} })).toBe(10);
    expect(resolveTargetUserId({ path: '/Admin/User/Detail', query: { userId: '7', Id: '5' } })).toBe(7);
    expect(resolveTargetUserId({ path: '/Admin/User/Detail', query: { Id: '5' } })).toBe(5);
    expect(resolveTargetUserId({ path: '/Admin/User/Edit', query: { id: '6' } })).toBe(6);
    expect(resolveTargetUserId({ path: '/Admin/UserConnect', query: { userId: '7', Id: '5' } })).toBe(7);
    // 关联列表页上的记录 id 不应被当成用户编号
    expect(resolveTargetUserId({ path: '/Admin/UserConnect', query: { Id: '5' } })).toBe(0);
    expect(resolveTargetUserId({ path: '/Admin/UserToken', query: { id: '5' } })).toBe(0);
    expect(resolveTargetUserId({ path: '/Admin/User/Detail', query: { userId: '0', Id: '5' } })).toBe(5);
    expect(resolveTargetUserId({ path: '/Admin/User/Detail', query: { userId: 'abc', Id: '-5' } })).toBe(0);
  });

  it('路径识别大小写与连字符归一', () => {
    expect(resolveAccountKey('/account/profile')).toBe('profile');
    expect(resolveAccountKey('/Account/Security/')).toBe('security');
    expect(resolveAccountKey('/account/tenants?x=1')).toBe('tenants');
    expect(resolveAccountKey('/account')).toBeNull();
    expect(resolveUserRouteKey('/Admin/User/Detail')).toBe('basic');
    expect(resolveUserRouteKey('/admin/user/detail/12')).toBe('basic');
    expect(resolveUserRouteKey('/Admin/User/Edit/3')).toBe('basic');
    expect(resolveUserRouteKey('/Admin/UserConnect')).toBe('binds');
    expect(resolveUserRouteKey('/admin/user-token')).toBe('tokens');
    expect(resolveUserRouteKey('/Admin/OAuthLog')).toBe('oauth');
    expect(resolveUserRouteKey('/Admin/Log')).toBe('logs');
    expect(resolveUserRouteKey('/Admin/NotificationRecord')).toBe('notices');
    expect(resolveUserRouteKey('/Admin/User')).toBeNull();
    expect(resolveUserRouteKey('/home')).toBeNull();
  });
});

describe('UserNav 本人账户上下文', () => {
  it('多租户关闭时只有资料与账号安全', () => {
    const model = buildUserNavModel({ path: '/account/profile', ...adminBase, enableTenant: false });
    expect(model?.kind).toBe('account');
    expect(model?.targetId).toBe(0);
    expect(model?.items.map((item) => item.key)).toEqual(['profile', 'security']);
    expect(model?.items.map((item) => item.label)).toEqual(['个人资料', '账号安全']);
    expect(model?.items.find((item) => item.active)?.key).toBe('profile');
    expect(model?.items.every((item) => Object.keys(item.query).length === 0)).toBe(true);
  });

  it('多租户开启时出现我的租户；已在租户页时忽略开关短暂缺失', () => {
    const enabled = buildUserNavModel({ path: '/account/security', ...adminBase, enableTenant: true });
    expect(enabled?.items.map((item) => item.key)).toEqual(['profile', 'security', 'tenants']);
    expect(enabled?.items.find((item) => item.active)?.key).toBe('security');
    expect(enabled?.items.find((item) => item.key === 'tenants')?.path).toBe('/account/tenants');

    const tenantsPage = buildUserNavModel({ path: '/account/tenants', ...adminBase, enableTenant: false });
    expect(tenantsPage?.items.map((item) => item.key)).toEqual(['profile', 'security', 'tenants']);
    expect(tenantsPage?.items.find((item) => item.active)?.key).toBe('tenants');
  });

  it('普通用户也能看到本人账户导航；非账户路径不生成', () => {
    const model = buildUserNavModel({ path: '/account/profile', isSystemAdmin: false, currentUserId: 1, enableTenant: true });
    expect(model?.kind).toBe('account');
    expect(buildUserNavModel({ path: '/home', ...adminBase })).toBeNull();
    expect(buildUserNavModel({ path: '/Admin/User', ...adminBase })).toBeNull();
  });
});

describe('UserNav 管理员目标用户上下文', () => {
  it('管理员进入 Detail：六项齐全，链接保留目标，仅资料详情激活', () => {
    const model = buildUserNavModel({
      path: '/Admin/User/Detail',
      query: { Id: '10086', pageIndex: '3', q: 'any' },
      ...adminBase,
    });
    expect(model?.kind).toBe('user');
    expect(model?.targetId).toBe(10086);
    expect(model?.items.map((item) => item.key)).toEqual(['basic', 'binds', 'tokens', 'oauth', 'logs', 'notices']);
    expect(model?.items.map((item) => item.label)).toEqual(['资料详情', '关联账号', '令牌', 'OAuth 日志', '操作日志', '通知记录']);

    const active = model!.items.filter((item) => item.active);
    expect(active.map((item) => item.key)).toEqual(['basic']);
    expect(model?.items[0].query).toEqual({ Id: '10086' });
    expect(model?.items[1]).toMatchObject({ path: '/Admin/UserConnect', query: { userId: '10086' } });
    expect(model?.items[2]).toMatchObject({ path: '/Admin/UserToken', query: { userId: '10086' } });
    expect(model?.items[3]).toMatchObject({ path: '/Admin/OAuthLog', query: { userId: '10086' } });
    expect(model?.items[4]).toMatchObject({ path: '/Admin/Log', query: { userId: '10086' } });
    expect(model?.items[5]).toMatchObject({
      path: '/Admin/NotificationRecord',
      query: { userId: '10086', channel: 'InApp' },
    });
    // 当前页的筛选、分页等无关查询串不能带进目标链接
    expect(JSON.stringify(model?.items.map((item) => item.query))).not.toContain('pageIndex');
  });

  it('Edit 路径激活资料详情；Detail/:id 参数优先于 userId', () => {
    const edit = buildUserNavModel({ path: '/Admin/User/Edit', query: { Id: '12' }, ...adminBase });
    expect(edit?.items.find((item) => item.active)?.key).toBe('basic');
    expect(edit?.targetId).toBe(12);

    const byParam = buildUserNavModel({ path: '/Admin/User/Detail/8', params: { id: '8' }, query: { userId: '9' }, ...adminBase });
    expect(byParam?.targetId).toBe(8);
    expect(byParam?.items[0].query).toEqual({ Id: '8' });
  });

  it.each([
    ['/Admin/UserConnect', 'binds', 'userId'],
    ['/Admin/UserToken', 'tokens', 'userId'],
    ['/Admin/OAuthLog', 'oauth', 'userId'],
    ['/Admin/Log', 'logs', 'userId'],
    ['/Admin/NotificationRecord', 'notices', 'userId'],
  ])('关联列表 %s 激活 %s 并保留 userId', (path, activeKey) => {
    const model = buildUserNavModel({ path, query: { userId: '7' }, ...adminBase });
    expect(model?.kind).toBe('user');
    expect(model?.items.find((item) => item.active)?.key).toBe(activeKey);
    expect(model?.items.filter((item) => item.active)).toHaveLength(1);
    expect(model?.items.find((item) => item.key === activeKey)?.query.userId).toBe('7');
    if (activeKey === 'notices') {
      expect(model?.items.find((item) => item.active)?.query.channel).toBe('InApp');
    }
  });

  it('目标为本人时允许（与最新 Vue 同口径）', () => {
    const self = buildUserNavModel({
      path: '/Admin/User/Detail',
      query: { Id: '5' },
      currentUserId: 5,
      isSystemAdmin: false,
      enableTenant: false,
    });
    expect(self?.kind).toBe('user');
    expect(self?.targetId).toBe(5);
  });
});

describe('UserNav 隐藏条件与权限边界', () => {
  it('非管理员通过 ?userId= 指向他人时不生成上下文', () => {
    for (const isSystemAdmin of [false, undefined]) {
      const model = buildUserNavModel({
        path: '/Admin/UserConnect',
        query: { userId: '10086' },
        currentUserId: 1,
        isSystemAdmin,
        enableTenant: true,
      });
      expect(model, `isSystemAdmin=${String(isSystemAdmin)}`).toBeNull();
    }
  });

  it('缺少目标编号、非法编号、无关路径都不生成', () => {
    expect(buildUserNavModel({ path: '/Admin/User/Detail', ...adminBase })).toBeNull();
    expect(buildUserNavModel({ path: '/Admin/UserConnect', query: { userId: '0' }, ...adminBase })).toBeNull();
    expect(buildUserNavModel({ path: '/Admin/Log', query: { userId: '-3' }, ...adminBase })).toBeNull();
    expect(buildUserNavModel({ path: '/Admin/UserToken', query: { userId: '1.2' }, ...adminBase })).toBeNull();
    expect(buildUserNavModel({ path: '/Admin/User', query: { userId: '1' }, ...adminBase })).toBeNull();
    expect(buildUserNavModel({ path: '/home', query: { userId: '1' }, ...adminBase })).toBeNull();
    expect(buildUserNavModel({ path: '/notify', ...adminBase })).toBeNull();
    // 当前用户编号缺失且非管理员：不能凭 currentUserId 巧合通过
    expect(
      buildUserNavModel({ path: '/Admin/User/Detail', query: { Id: '5' }, currentUserId: 0, isSystemAdmin: false }),
    ).toBeNull();
  });
});

describe('用户列表深链查询参数', () => {
  it('只在用户相关列表页消费 userId，通知记录补 channel', () => {
    expect(resolveUserListQuery('/Admin/UserConnect', { userId: '7' })).toEqual({ userId: '7' });
    expect(resolveUserListQuery('/Admin/Log', { userId: ['7', '8'] })).toEqual({ userId: '7' });
    expect(resolveUserListQuery('/Admin/NotificationRecord', { userId: '7' })).toEqual({ userId: '7', channel: 'InApp' });
    expect(resolveUserListQuery('/Admin/NotificationRecord', { userId: '7', channel: 'Mail' })).toEqual({
      userId: '7',
      channel: 'Mail',
    });
    expect(resolveUserListQuery('/Admin/User', { userId: '1' })).toEqual({ userId: '1' });
  });

  it('非法目标或其它页面不产生搜索条件', () => {
    expect(resolveUserListQuery('/Admin/UserConnect', { userId: 'abc' })).toEqual({});
    expect(resolveUserListQuery('/Admin/UserConnect', { userId: '0' })).toEqual({});
    expect(resolveUserListQuery('/Admin/TenantUser', { userId: '1' })).toEqual({});
    expect(resolveUserListQuery('/home', { userId: '1' })).toEqual({});
    expect(resolveUserListQuery('/Admin/NotificationRecord', {})).toEqual({});
  });
});
