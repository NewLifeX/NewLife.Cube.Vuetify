import { describe, expect, it } from 'vitest';
import type { MenuItem } from '@newlifex/cube';
import { filterMenus, findMenuChain, flattenMenus, leafMenus, resolveListPageHeader, resolveMenuIcon } from '@/utils/menu';

/** 测试夹具：菜单节点可带后端下发的 remark，children 递归同型 */
type TestMenuItem = Omit<MenuItem, 'children'> & {
  remark?: string;
  children: TestMenuItem[];
};

const menus = [
  {
    id: 1,
    name: 'School',
    displayName: '教务系统',
    parentId: 0,
    url: '/School',
    children: [
      { id: 2, name: 'Class', displayName: '班级', parentId: 1, url: '/School/Class' },
      { id: 3, name: 'Student', displayName: '学生', parentId: 1, url: '/School/Student' },
    ],
  },
  {
    id: 4,
    name: 'Admin',
    displayName: '系统管理',
    parentId: 0,
    url: '/Admin',
    children: [{ id: 5, name: 'User', displayName: '用户', parentId: 4, url: '/Admin/User' }],
  },
] as MenuItem[];

describe('菜单工具', () => {
  it('扁平化包含所有层级', () => {
    expect(flattenMenus(menus).map((item) => item.name)).toEqual(['School', 'Class', 'Student', 'Admin', 'User']);
  });

  it('关键字过滤保留祖先链', () => {
    const result = filterMenus(menus, '学');
    expect(result).toHaveLength(1);
    expect(result[0].displayName).toBe('教务系统');
    expect(result[0].children?.map((item) => item.displayName)).toEqual(['学生']);
  });

  it('目录命中时保留完整子树', () => {
    const result = filterMenus(menus, '教务');
    expect(result[0].children).toHaveLength(2);
  });

  it('空关键字返回原树', () => {
    expect(filterMenus(menus, '  ')).toBe(menus);
  });

  it('面包屑链按路径回溯', () => {
    expect(findMenuChain(menus, '/School/Student').map((item) => item.displayName)).toEqual(['教务系统', '学生']);
    expect(findMenuChain(menus, '/Unknown')).toEqual([]);
  });

  it('叶子菜单只含有 URL 的节点', () => {
    expect(leafMenus(menus).map((item) => item.url)).toEqual(['/School', '/School/Class', '/School/Student', '/Admin', '/Admin/User']);
  });

  it('FontAwesome 图标映射到 MDI', () => {
    expect(resolveMenuIcon('fa-user')).toBe('mdi-account');
    expect(resolveMenuIcon('fa-table')).toBe('mdi-table');
    expect(resolveMenuIcon('mdi-home')).toBe('mdi-home');
    expect(resolveMenuIcon('fa-unknown')).toBe('mdi-unknown');
    expect(resolveMenuIcon(undefined)).toBe('mdi-apps');
  });
});

const headerMenus: TestMenuItem[] = [
  {
    id: 10,
    name: 'Admin',
    displayName: '系统管理',
    parentId: 0,
    url: '/Admin',
    visible: true,
    children: [
      {
        id: 11,
        name: 'User',
        displayName: '用户管理',
        parentId: 10,
        url: '/Admin/User',
        visible: true,
        remark: '  维护系统用户与角色  ',
        children: [],
      },
      { id: 12, name: 'Role', displayName: '角色管理', parentId: 10, url: '/Admin/Role', visible: true, remark: '   ', children: [] },
      { id: 13, name: 'Audit', displayName: '   ', parentId: 10, url: '/Admin/Audit', visible: true, children: [] },
    ],
  },
];

// 真实菜单顺序：更长的兄弟 URL 在较短的 URL 之前；旧 findMenuChain 同深度按后者覆盖
const siblingOrderMenus: TestMenuItem[] = [
  {
    id: 30,
    name: 'Admin',
    displayName: '系统管理',
    parentId: 0,
    url: '/Admin',
    visible: true,
    children: [
      {
        id: 31,
        name: 'UserOnline',
        displayName: '在线用户',
        parentId: 30,
        url: '/Admin/User/Online',
        visible: true,
        remark: '在线用户描述',
        children: [],
      },
      {
        id: 32,
        name: 'User',
        displayName: '用户管理',
        parentId: 30,
        url: '/Admin/User',
        visible: true,
        remark: '用户描述',
        children: [],
      },
    ],
  },
];

// 后端以 `~` 表示快捷入口根，子菜单仍保存实际页面 URL
const quickHeaderMenus: TestMenuItem[] = [
  {
    id: 20,
    name: '~',
    displayName: '快捷入口',
    parentId: 0,
    url: '~',
    visible: true,
    children: [
      {
        id: 21,
        name: 'UserQuick',
        displayName: '快捷用户',
        parentId: 20,
        url: '/Admin/User',
        visible: true,
        remark: '快捷入口描述',
        children: [],
      },
    ],
  },
];

// `~` 前缀是后端区域根菜单（如 ~/Ai、~/Sso），不是前端路由，不能剥掉 `~` 参与精确命中
const areaRootMenus: TestMenuItem[] = [
  {
    id: 40,
    name: 'AdminRoot',
    displayName: '后台区域',
    parentId: 0,
    url: '~/Admin',
    visible: false,
    children: [],
  },
  {
    id: 41,
    name: 'Admin',
    displayName: '系统管理',
    parentId: 0,
    url: '/Admin',
    visible: true,
    children: [],
  },
];

// 同 URL 重复菜单：隐藏项在前、可见正式菜单在后，页头应优先可见菜单
const duplicateUrlMenus: TestMenuItem[] = [
  {
    id: 50,
    name: 'UserHidden',
    displayName: '隐藏用户',
    parentId: 0,
    url: '/Admin/User',
    visible: false,
    remark: '隐藏描述',
    children: [],
  },
  {
    id: 51,
    name: 'User',
    displayName: '用户管理',
    parentId: 0,
    url: '/Admin/User',
    visible: true,
    remark: '可见描述',
    children: [],
  },
];

describe('列表页头（C-01）', () => {
  it('取当前菜单名与描述并去除描述首尾空白', () => {
    expect(resolveListPageHeader(headerMenus, '/Admin/User')).toEqual({
      title: '用户管理',
      remark: '维护系统用户与角色',
    });
  });

  it('精确 URL 优先：同深度兄弟菜单靠后覆盖时不误取父级路径', () => {
    expect(resolveListPageHeader(siblingOrderMenus, '/Admin/User/Online')).toEqual({
      title: '在线用户',
      remark: '在线用户描述',
    });
    expect(resolveListPageHeader(siblingOrderMenus, '/Admin/User')).toEqual({
      title: '用户管理',
      remark: '用户描述',
    });
  });

  it('精确 URL 命中忽略大小写与尾斜杠', () => {
    expect(resolveListPageHeader(siblingOrderMenus, '/admin/user/online/')?.title).toBe('在线用户');
  });

  it('同 URL 精确命中优先可见菜单，隐藏菜单在前也不覆盖', () => {
    expect(resolveListPageHeader(duplicateUrlMenus, '/Admin/User')).toEqual({
      title: '用户管理',
      remark: '可见描述',
    });
  });

  it('同 URL 仅有隐藏菜单时按隐藏菜单兜底', () => {
    expect(resolveListPageHeader([duplicateUrlMenus[0]], '/Admin/User')).toEqual({
      title: '隐藏用户',
      remark: '隐藏描述',
    });
  });

  it('深层路径未精确命中时回退旧层级兜底', () => {
    expect(resolveListPageHeader(siblingOrderMenus, '/Admin/User/Edit/1')?.title).toBe('用户管理');
  });

  it('`~` 快捷入口的子菜单按实际 URL 参与精确命中', () => {
    expect(resolveListPageHeader(quickHeaderMenus, '/Admin/User')).toEqual({
      title: '快捷用户',
      remark: '快捷入口描述',
    });
  });

  it('`~` 前缀区域根菜单不参与精确命中，避免把 ~/Admin 当成 /Admin', () => {
    expect(resolveListPageHeader(areaRootMenus, '/Admin')).toEqual({ title: '系统管理', remark: '' });
  });

  it('无描述或描述为空白时返回空串，供页头隐藏右侧', () => {
    expect(resolveListPageHeader(headerMenus, '/Admin/Role')?.remark).toBe('');
  });

  it('显示名为空时回退菜单名', () => {
    expect(resolveListPageHeader(headerMenus, '/Admin/Audit')?.title).toBe('Audit');
  });

  it('未命中菜单时返回 null', () => {
    expect(resolveListPageHeader(headerMenus, '/Unknown')).toBeNull();
    expect(resolveListPageHeader([], '/Admin/User')).toBeNull();
  });
});
