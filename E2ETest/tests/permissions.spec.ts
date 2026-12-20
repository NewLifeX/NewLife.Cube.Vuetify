import { expect, test, type APIRequestContext } from '@playwright/test';
import { apiCreate, apiDelete, unique6 } from './helpers';

let ctx: APIRequestContext;
let roleId: number | undefined;
let userName: string | undefined;
let userPassword = 'e2e6pass123';

interface MenuNode {
  id: number;
  name?: string;
  displayName?: string;
  url?: string;
  children?: MenuNode[];
}

function findMenu(nodes: MenuNode[], predicate: (node: MenuNode) => boolean): MenuNode | undefined {
  for (const node of nodes) {
    if (predicate(node)) return node;
    const child = findMenu(node.children ?? [], predicate);
    if (child) return child;
  }
  return undefined;
}

test.beforeAll(async ({ playwright, baseURL }) => {
  ctx = await playwright.request.newContext({ baseURL, storageState: '.auth/admin.json' });
  // 菜单编号由数据库首次初始化生成，不能依赖历史演示库中的固定编号
  const menuRes = await ctx.get('/Cube/MenuTree');
  expect(menuRes.ok()).toBeTruthy();
  const menus = ((await menuRes.json()).data ?? []) as MenuNode[];
  const systemMenu = findMenu(menus, (item) => item.url === '/Admin' || item.displayName === '系统管理' || item.name === 'Admin');
  const userMenu = findMenu(menus, (item) => (item.url ?? '').toLowerCase() === '/admin/user');
  expect(systemMenu, '未找到系统管理菜单').toBeTruthy();
  expect(userMenu, '未找到用户菜单').toBeTruthy();
  const suffix = unique6('role');
  const role = await apiCreate(ctx, '/api/Admin/Role', {
    Name: suffix,
    Type: 2,
    Enable: true,
    DataScope: 0,
    Sort: 1,
    Ex1: 0,
    Ex2: 0,
    Ex3: 0,
    // 只授权“系统管理”下的“用户”，且仅查看位；编号从当前菜单树读取
    Permission: `${systemMenu!.id}#1,${userMenu!.id}#1`,
  });
  roleId = role.id;

  userName = unique6('restricted');
  await apiCreate(ctx, '/api/Admin/User', {
    Name: userName,
    DisplayName: userName,
    Password: userPassword,
    Sex: 1,
    Enable: true,
    RoleIds: String(roleId),
  });
});

test.afterAll(async () => {
  if (userName) {
    const res = await ctx.get('/api/Admin/User', { params: { pageIndex: 1, pageSize: 100, q: userName } });
    const json = await res.json();
    for (const row of json.data ?? []) await apiDelete(ctx, `/api/Admin/User/${row.id}`);
  }
  if (roleId) await apiDelete(ctx, `/api/Admin/Role/${roleId}`);
  await ctx.dispose();
});

test.describe('角色差异与权限拦截', () => {
  test('管理员可见系统管理与魔方管理及完整按钮', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.v-data-table')).toBeVisible();
    const drawer = page.locator('.v-navigation-drawer.app-sider');
    await expect(drawer.getByText('系统管理', { exact: true })).toBeVisible();
    await expect(drawer.getByText('魔方管理', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '新增', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '删除全部', exact: true })).toBeVisible();
  });

  test('受限账号只看到授权菜单/按钮，直接访问未授权页被拦截', async ({ browser, baseURL }) => {
    expect(userName).toBeTruthy();
    const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();

    await page.goto('/login');
    await page.getByPlaceholder('请输入用户名').fill(userName!);
    await page.getByPlaceholder('请输入密码').fill(userPassword);
    await page.getByRole('button', { name: '登录', exact: true }).click();
    await page.waitForURL('**/home');

    const drawer = page.locator('.v-navigation-drawer.app-sider');
    await expect(drawer.getByText('系统管理', { exact: true })).toBeVisible();
    await expect(drawer.getByText('魔方管理', { exact: true })).toHaveCount(0);
    await drawer.getByRole('option', { name: '系统管理', exact: true }).first().click();
    await expect(drawer.getByText('用户', { exact: true })).toBeVisible();
    await expect(drawer.getByText('角色', { exact: true })).toHaveCount(0);

    // 用户页只有查看权限：无新增/批量删除/删除全部/导入
    await page.goto('/Admin/User');
    await expect(page.locator('.v-data-table')).toBeVisible();
    await expect(page.getByRole('button', { name: '新增', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '批量删除', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '删除全部', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '导入', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '导出', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: '高级', exact: true }).click();
    const advanced = page.locator('.v-overlay--active .advanced-list');
    await expect(advanced.getByText('导出 Excel', { exact: true })).toBeVisible();
    await expect(advanced.getByText('导入', { exact: true })).toHaveCount(0);
    await page.keyboard.press('Escape');

    // 未授权实体：直接访问时列表接口 403，页面给出明确提示
    await page.goto('/Admin/Role');
    await expect(page.getByText('没有查看权限', { exact: true }).first()).toBeVisible({ timeout: 20_000 });

    // 未授权接口直接返回 403
    const login = await playwrightRequestLogin(context.request, baseURL!, userName!, userPassword);
    const res = await context.request.get('/api/Admin/Role', {
      headers: { Authorization: `Bearer ${login}` },
      params: { pageIndex: 1, pageSize: 5 },
    });
    expect(res.status()).toBe(403);

    await context.close();
  });
});

/** 用受限账号换一个访问令牌，验证接口层同样拒绝 */
async function playwrightRequestLogin(
  request: import('@playwright/test').APIRequestContext,
  baseURL: string,
  username: string,
  password: string,
) {
  const res = await request.post(`${baseURL}/Auth/Login`, { data: { username, password } });
  expect(res.ok()).toBeTruthy();
  const json = await res.json();
  const token = json.data?.access_token ?? json.data?.accessToken;
  expect(token).toBeTruthy();
  return token as string;
}
