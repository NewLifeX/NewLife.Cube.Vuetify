import { describe, expect, it } from 'vitest';
import type { MenuItem } from '@newlifex/cube';
import { searchMenus } from '@/utils/menu';

/** 后端 /Cube/MenuTree 的 searchable 字段尚未进入共享 MenuItem 类型，这里按实际下发补齐 */
type TestMenuItem = Omit<MenuItem, 'children'> & {
  searchable?: boolean;
  children: TestMenuItem[];
};

function menu(partial: Partial<TestMenuItem> & { id: number; name: string }): TestMenuItem {
  return {
    displayName: partial.displayName ?? partial.name,
    parentId: partial.parentId ?? 0,
    url: partial.url ?? '',
    visible: partial.visible ?? true,
    children: partial.children ?? [],
    ...partial,
  };
}

const tree: TestMenuItem[] = [
  menu({
    id: 1,
    name: 'Admin',
    displayName: '系统管理',
    url: '/Admin',
    children: [
      // 租户关系页：后端 Searchable=false，默认隐藏，只能从租户列表行「成员」进入
      menu({
        id: 2,
        name: 'TenantUser',
        displayName: '租户关系',
        url: '/Admin/TenantUser',
        parentId: 1,
        visible: false,
        pinYin: 'zuhuguanxi',
        initials: 'zhgx',
        searchable: false,
      }),
      menu({ id: 3, name: 'User', displayName: '用户管理', url: '/Admin/User', parentId: 1 }),
      // 未下发 searchable 的隐藏页沿用原行为：不出现在侧栏，但可被搜索
      menu({ id: 4, name: 'Hidden', displayName: '隐藏页', url: '/Admin/Hidden', parentId: 1, visible: false }),
      // searchable=false 与 visible 解耦：即使可见也不参与搜索
      menu({ id: 5, name: 'Tenant', displayName: '租户设置', url: '/Admin/Tenant', parentId: 1, searchable: false }),
      menu({ id: 6, name: 'Department', displayName: '部门管理', url: '/Admin/Department', parentId: 1, searchable: true }),
    ],
  }),
];

describe('菜单搜索排除 searchable=false', () => {
  it('租户关系页显式 searchable=false 时按名称与拼音都搜不到', () => {
    expect(searchMenus(tree, '租户关系')).toEqual([]);
    expect(searchMenus(tree, 'TenantUser')).toEqual([]);
    expect(searchMenus(tree, 'zuhuguanxi')).toEqual([]);
  });

  it('同组其它菜单仍可正常搜索', () => {
    expect(searchMenus(tree, '用户').map((item) => item.menu.url)).toEqual(['/Admin/User']);
    expect(searchMenus(tree, '部门').map((item) => item.menu.url)).toEqual(['/Admin/Department']);
  });

  it('未标记 searchable 的隐藏菜单沿用原行为，仍参与搜索', () => {
    expect(searchMenus(tree, '隐藏').map((item) => item.menu.url)).toEqual(['/Admin/Hidden']);
  });

  it('显式 searchable=false 与 visible 无关，可见菜单同样排除', () => {
    expect(searchMenus(tree, '租户设置')).toEqual([]);
  });

  it('显式 searchable=true 正常参与搜索', () => {
    expect(searchMenus(tree, '部门').map((item) => item.menu.url)).toEqual(['/Admin/Department']);
  });
});