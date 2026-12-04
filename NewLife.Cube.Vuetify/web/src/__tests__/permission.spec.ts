import { describe, expect, it } from 'vitest';
import {
  buildQuickGranted,
  collectSubtreeIds,
  hasFlag,
  PERMISSION_ALL,
  serializePermissions,
  togglePermission,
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

describe('角色权限树（H-02）', () => {
  it('收集子树包含自身与所有子孙', () => {
    expect(collectSubtreeIds(tree, 1)).toEqual([1, 2, 3]);
    expect(collectSubtreeIds(tree, 2)).toEqual([2]);
    expect(collectSubtreeIds(tree, 99)).toEqual([]);
  });

  it('快捷只读只授予查看位', () => {
    expect(buildQuickGranted(tree, 1, 'readonly')).toEqual({ 1: 1, 2: 1, 3: 1 });
  });

  it('快捷全部授予 All 位', () => {
    expect(buildQuickGranted(tree, 2, 'all')).toEqual({ 2: PERMISSION_ALL });
  });

  it('快捷无权限不产生授权项', () => {
    expect(buildQuickGranted(tree, 1, 'none')).toEqual({});
  });

  it('切换权限位可增可删', () => {
    const granted = togglePermission({ 2: 1 }, 2, 2);
    expect(granted[2]).toBe(3);
    const removed = togglePermission(granted, 2, 1);
    expect(removed[2]).toBe(2);
    expect(togglePermission({ 2: 2 }, 2, 2)).toEqual({});
  });

  it('序列化为后端权限串，All 转 -1（Int32）', () => {
    expect(serializePermissions({ 3: 1, 1: 2 })).toBe('1#2,3#1');
    expect(serializePermissions({ 25: PERMISSION_ALL })).toBe('25#-1');
    expect(serializePermissions({ 1: 0 })).toBe('');
  });

  it('权限位包含判断', () => {
    expect(hasFlag(3, 1)).toBe(true);
    expect(hasFlag(3, 4)).toBe(false);
    expect(hasFlag(undefined, 1)).toBe(false);
  });
});
