import { describe, expect, it } from 'vitest';
import {
  createRequestSerial,
  filterTenantRoles,
  hasMemberId,
  memberGuard,
  readPageTotal,
  readRecord,
  readRecordList,
  readTenantId,
  shouldLoadNextPage,
  toMemberRow,
} from '@/utils/tenantMember';

describe('租户成员管理（SPA-63r）', () => {
  it('入口 tenantId：只认正整数，大小写与数组兼容，非法值归 0', () => {
    expect(readTenantId({ tenantId: '5' })).toBe(5);
    expect(readTenantId({ TenantId: '7' })).toBe(7);
    expect(readTenantId({ tenantId: ['9', '8'] })).toBe(9);
    expect(readTenantId({ tenantId: '0' })).toBe(0);
    expect(readTenantId({ tenantId: 'abc' })).toBe(0);
    expect(readTenantId({})).toBe(0);
    expect(readTenantId(null)).toBe(0);
  });

  it('列表解包与总条数：兼容裸数组 / data 数组 / items', () => {
    expect(readRecordList([{ a: 1 }])).toEqual([{ a: 1 }]);
    expect(readRecordList({ data: [{ b: 2 }] })).toEqual([{ b: 2 }]);
    expect(readRecordList({ data: { items: [{ c: 3 }] } })).toEqual([{ c: 3 }]);
    expect(readRecordList(null)).toEqual([]);
    expect(readPageTotal({ page: { totalCount: 45 } })).toBe(45);
    expect(readPageTotal({ page: { total: 3 } })).toBe(3);
    expect(readPageTotal({})).toBeNull();
    expect(readRecord({ data: { id: 1 } })).toEqual({ id: 1 });
  });

  it('翻页：只有本页已满且未取完才继续', () => {
    expect(shouldLoadNextPage(200, 200, 200, 245)).toBe(true);
    expect(shouldLoadNextPage(45, 45, 200, 45)).toBe(false);
    expect(shouldLoadNextPage(200, 200, 200, null)).toBe(false);
    expect(shouldLoadNextPage(100, 100, 200, 300)).toBe(false);
  });

  it('成员行归一：展示名优先，缺名退回编号；布尔兼容字符串', () => {
    expect(
      toMemberRow({ Id: 11, UserId: 3, UserName: '张三', RoleNames: '管理员', Enable: 'true', CreateTime: '2026-01-01' }),
    ).toEqual({ id: 11, userId: 3, userName: '张三', roleNames: '管理员', enable: true, joinedAt: '2026-01-01' });
    expect(toMemberRow({ id: 12, userId: 4 })).toMatchObject({ userName: '#4', enable: false });
    // 没有关系编号时不能当成功提交（hasMemberId=false）
    expect(hasMemberId(toMemberRow({ userId: 4 }))).toBe(false);
    expect(hasMemberId({ id: 1 })).toBe(true);
  });

  it('角色过滤：按租户允许列表收敛，未限制时保留全部', () => {
    const rows = [
      { Id: 1, Name: '系统' },
      { Id: 2, Name: '普通' },
      { Id: 3, Name: '租户' },
    ];
    expect(filterTenantRoles(rows, '1,3').map((role) => role.id)).toEqual([1, 3]);
    expect(filterTenantRoles(rows, ['2']).map((role) => role.id)).toEqual([2]);
    expect(filterTenantRoles(rows, '')).toHaveLength(3);
    expect(filterTenantRoles(rows, null)).toHaveLength(3);
  });

  it('保护规则：租户管理员不可停用/移除，本人不可移除', () => {
    expect(memberGuard(5, 5, 9)).toBe('admin');
    expect(memberGuard(9, 5, 9)).toBe('self');
    expect(memberGuard(7, 5, 9)).toBeNull();
    // 未知管理员/本人时不误判
    expect(memberGuard(7, 0, 0)).toBeNull();
  });

  it('请求序号：换租户后旧响应作废', () => {
    const serial = createRequestSerial();
    const first = serial.next();
    const second = serial.next();
    expect(serial.isCurrent(first)).toBe(false);
    expect(serial.isCurrent(second)).toBe(true);
    expect(serial.isCurrent(0)).toBe(false);
  });
});
