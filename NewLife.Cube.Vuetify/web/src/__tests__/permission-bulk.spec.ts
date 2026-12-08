import { describe, expect, it } from 'vitest';
import {
  buildBulkGranted,
  buildQuickGranted,
  isFlagEditable,
  parsePermissionTree,
  PERMISSION_ALL,
  PERMISSION_OWNED_MASK,
  serializePermissions,
  type PermissionNode,
} from '@/utils/permission';

const tree: PermissionNode[] = [
  {
    id: 1,
    name: 'Admin',
    displayName: '系统管理',
    granted: 0,
    children: [
      { id: 2, name: 'User', displayName: '用户', flags: [{ value: 1, name: '查看' }, { value: 2, name: '新增' }], granted: 1 },
      { id: 3, name: 'Role', displayName: '角色', flags: [{ value: 1, name: '查看' }], granted: 0 },
    ],
  },
];

describe('角色权限整菜单快捷操作（SPA-49r）', () => {
  it('解析权限树响应：restricted 缺省为 false，grantedFlags 缺省为 Owned', () => {
    expect(parsePermissionTree({ data: { tree, restricted: true } })).toEqual({
      tree,
      restricted: true,
      grantedFlags: PERMISSION_OWNED_MASK,
    });
    // 信封在 data 里、PascalCase 也要认
    expect(parsePermissionTree({ data: { Tree: tree, Restricted: true, GrantedFlags: 255 } })).toEqual({
      tree,
      restricted: true,
      grantedFlags: 255,
    });
    expect(parsePermissionTree(null)).toEqual({ tree: [], restricted: false, grantedFlags: PERMISSION_OWNED_MASK });
  });

  it('非受限：全部权限给 All、只读只授予查看位、清空全部移除', () => {
    expect(buildBulkGranted(tree, 'all', { restricted: false })).toEqual({ 2: PERMISSION_ALL, 3: PERMISSION_ALL });
    expect(buildBulkGranted(tree, 'readonly', { restricted: false })).toEqual({ 2: 1, 3: 1 });
    expect(buildBulkGranted(tree, 'none')).toEqual({});
  });

  it('受限（租户管理员）：全部权限只给 Owned 内的位，查看位永远可给', () => {
    const restrictedAll = buildBulkGranted(tree, 'all', { restricted: true });
    // 不含「全部权限」位（0xFFFFFFFF），且没有负值（UInt32 语义）
    expect(restrictedAll[2]).toBe(PERMISSION_OWNED_MASK);
    expect(restrictedAll[2] & PERMISSION_ALL).toBe(restrictedAll[2]);
    expect(restrictedAll[2]).toBeGreaterThan(0);
    expect(isFlagEditable(1, true)).toBe(true);
    expect(isFlagEditable(0x80000000, true, PERMISSION_OWNED_MASK)).toBe(false);
    expect(isFlagEditable(0x80000000, false)).toBe(true);
  });

  it('受限后的权限串仍按 Int32 序列化，后端可解析', () => {
    const restrictedAll = buildBulkGranted(tree, 'all', { restricted: true });
    const text = serializePermissions(restrictedAll);
    expect(text).toBe('2#268435455,3#268435455');
    // 非受限的全量授权仍写成 -1
    expect(serializePermissions(buildBulkGranted(tree, 'all'))).toContain('#-1');
  });

  it('逐菜单快捷授权在受限模式同样收敛到掩码内', () => {
    expect(buildQuickGranted(tree, 2, 'all', PERMISSION_OWNED_MASK)).toEqual({ 2: PERMISSION_OWNED_MASK });
    expect(buildQuickGranted(tree, 2, 'all')).toEqual({ 2: PERMISSION_ALL });
  });
});
