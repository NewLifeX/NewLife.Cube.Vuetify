import { describe, expect, it } from 'vitest';
import type { MenuItem } from '@newlifex/cube';
import { findMenuChain, quickMenus, searchMenus, visibleMenus } from '@/utils/menu';

function menu(partial: Partial<MenuItem> & { id: number; name: string }): MenuItem {
  return {
    displayName: partial.displayName ?? partial.name,
    parentId: partial.parentId ?? 0,
    url: partial.url ?? '',
    visible: partial.visible ?? true,
    children: partial.children ?? [],
    ...partial,
  } as MenuItem;
}

const tree: MenuItem[] = [
  menu({
    id: 1,
    name: 'Admin',
    displayName: '系统管理',
    url: '/Admin',
    pinYin: 'xitongguanli',
    initials: 'xtgl',
    children: [
      menu({
        id: 2,
        name: 'User',
        displayName: '用户',
        url: '/Admin/User',
        parentId: 1,
        pinYin: 'yonghu',
        initials: 'yh',
      }),
      menu({
        id: 3,
        name: 'Hidden',
        displayName: '隐藏页',
        url: '/Admin/Hidden',
        parentId: 1,
        visible: false,
        pinYin: 'yincangye',
        initials: 'ycy',
      }),
    ],
  }),
  menu({ id: 4, name: '~', displayName: '快捷', url: '~', children: [
    menu({ id: 5, name: 'Todo', displayName: '待办', url: '/Todo', parentId: 4 }),
  ] }),
];

describe('菜单搜索（B-06）', () => {
  it('按显示名命中', () => {
    const result = searchMenus(tree, '用户');
    expect(result.map((item) => item.menu.url)).toEqual(['/Admin/User']);
  });

  it('按拼音全拼与首字母命中', () => {
    expect(searchMenus(tree, 'yonghu').map((item) => item.menu.url)).toEqual(['/Admin/User']);
    expect(searchMenus(tree, 'xtgl').map((item) => item.menu.url)).toContain('/Admin/User');
  });

  it('隐藏菜单参与搜索', () => {
    expect(searchMenus(tree, 'yincang').map((item) => item.menu.url)).toEqual(['/Admin/Hidden']);
  });

  it('`~` 快捷入口根不参与搜索，但作为快捷入口来源', () => {
    expect(searchMenus(tree, '~')).toEqual([]);
    expect(quickMenus(tree).map((item) => item.url)).toEqual(['/Todo']);
  });

  it('多关键字（空格分隔）要求全部命中', () => {
    expect(searchMenus(tree, '系统 用户').map((item) => item.menu.url)).toEqual(['/Admin/User']);
    expect(searchMenus(tree, '系统 不存在')).toEqual([]);
  });

  it('空关键字返回空结果', () => {
    expect(searchMenus(tree, '   ')).toEqual([]);
  });
});

describe('菜单可见性与面包屑（B-02）', () => {
  it('过滤 visible=false 的节点', () => {
    const visible = visibleMenus(tree);
    const admin = visible.find((item) => item.name === 'Admin');
    expect(admin?.children?.map((item) => item.name)).toEqual(['User']);
  });

  it('面包屑按最长前缀匹配深层路由', () => {
    expect(findMenuChain(tree, '/Admin/User/Edit/1').map((item) => item.displayName)).toEqual(['系统管理', '用户']);
    expect(findMenuChain(tree, '/unknown')).toEqual([]);
  });
});
