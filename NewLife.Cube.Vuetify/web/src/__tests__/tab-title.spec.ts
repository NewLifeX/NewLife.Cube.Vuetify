import { afterEach, describe, expect, it } from 'vitest';
import type { MenuItem, TabItem } from '@newlifex/cube';
import { setLocale } from '@/i18n';
import { refreshTabTitles, resolveTabTitle } from '@/utils/tabTitle';

const menu = (id: number, name: string, url: string, children: MenuItem[] = []): MenuItem =>
  ({ id, name, displayName: name, url, children }) as MenuItem;

const menus: MenuItem[] = [
  menu(1, '系统管理', '/Admin', [menu(2, '用户', '/Admin/User'), menu(3, '部门', '/Admin/Department')]),
];

const tab = (path: string, title: string): TabItem => ({
  id: path,
  path,
  fullPath: path,
  title,
  closable: path !== '/home',
});

function fakeRouter(titles: Record<string, string>) {
  return {
    resolve: (path: string) => ({
      path: path.split('?')[0],
      meta: titles[path] ? { title: titles[path] } : {},
    }),
  } as unknown as Parameters<typeof refreshTabTitles>[2];
}

describe('resolveTabTitle', () => {
  afterEach(() => setLocale('zh-CN'));

  it('优先使用菜单链末级标题，未命中时退回路由标题和路径', () => {
    expect(resolveTabTitle(menus, '/Admin/User', '动态页面')).toBe('用户');
    expect(resolveTabTitle(menus, '/unknown', '未找到页面')).toBe('未找到页面');
    expect(resolveTabTitle(menus, '/unknown/deep')).toBe('/unknown/deep');
  });

  it('菜单标题使用当前语言词表', () => {
    setLocale('en-US');

    expect(resolveTabTitle(menus, '/home', '首页')).toBe('Home');
  });
});

describe('refreshTabTitles', () => {
  it('统一纠正旧会话中的旧标题与内部路由名', () => {
    const tabs = [
      { ...tab('/home', '旧首页'), closable: false },
      tab('/Admin/User', 'admin-user'),
      tab('/account/profile', '旧语言标题'),
    ];
    const router = fakeRouter({ '/home': '首页', '/account/profile': '个人资料' });

    const next = refreshTabTitles(tabs, menus, router);

    expect(next.map((item) => item.title)).toEqual(['首页', '用户', '个人资料']);
    expect(next.map((item) => item.id)).toEqual(tabs.map((item) => item.id));
    expect(next[1]).not.toBe(tabs[1]);
  });

  it('标题未变化时返回原数组，避免重复保存', () => {
    const tabs = [tab('/home', '首页'), tab('/Admin/User', '用户')];
    const router = fakeRouter({ '/home': '首页' });

    expect(refreshTabTitles(tabs, menus, router)).toBe(tabs);
  });
});
