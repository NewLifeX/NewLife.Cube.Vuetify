/**
 * SPA-63r 租户成员管理专用页（Vuetify 皮肤，全接口 mock）。
 *
 * 只启动皮肤自带的 Vite 开发服务，/Auth、/Cube、/Notify、/api 全部由 page.route 截获。
 * 覆盖：入口 tenantId、成员列表、按用户模糊搜索后加入（AddMember）、启停（ToggleMember）、
 * 移除（RemoveMember）与保护规则（租户管理员/本人不可移除）。
 */
import { expect, test, type Page, type Request } from '@playwright/test';
import { baseOrigin, json } from './mock-helpers';

interface Call {
  method: string;
  path: string;
  search: URLSearchParams;
  postData: string | null;
}

const TENANT = { id: 5, name: '租户五', managerId: 100, roleIds: '1,3' };
const ROLES = [
  { id: 1, name: '系统' },
  { id: 2, name: '普通' },
  { id: 3, name: '租户' },
];

interface MockState {
  calls: Call[];
  unexpected: string[];
  members: Array<Record<string, unknown>>;
}

async function setup(page: Page): Promise<MockState> {
  const state: MockState = {
    calls: [],
    unexpected: [],
    members: [
      { id: 11, userId: 100, userName: '管理员甲', roleNames: '系统', enable: true, createTime: '2026-01-01' },
      { id: 12, userId: 7, userName: '张三', roleNames: '租户', enable: true, createTime: '2026-01-02' },
    ],
  };

  await page.addInitScript(() => {
    document.cookie = 'token=e2e-token; path=/; SameSite=Lax';
    localStorage.setItem('cube.vuetify.lang', 'zh-CN');
  });

  await page.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== baseOrigin) {
      state.unexpected.push(`BLOCKED ${url.href}`);
      return route.abort();
    }
    const path = url.pathname;
    if (!/^\/(api|Cube|Auth|Sso|Notify|Mfa|Ai)(\/|$)/i.test(path)) return route.continue();
    state.calls.push({ method: request.method(), path, search: url.searchParams, postData: request.postData() });

    if (/^\/Auth\/LoginConfig$/i.test(path)) return json(route, { code: 0, data: {} });
    if (/^\/Cube\/Site$/i.test(path)) return json(route, { code: 0, data: { name: '成员 Mock', features: { menuSearch: false } } });
    if (/^\/Auth\/Info$/i.test(path)) {
      return json(route, {
        code: 0,
        data: { id: 7, name: 'zhangsan', displayName: '张三', isSystemAdmin: false, permission: '', enableTenant: true, tenantId: 5, tenants: [] },
      });
    }
    if (/^\/Cube\/MenuTree$/i.test(path)) return json(route, { code: 0, data: [] });
    if (/^\/Notify\/(Count|Recent)$/i.test(path)) return json(route, { code: 0, data: /Count/i.test(path) ? { count: 0 } : [] });
    if (/^\/Notify\/StreamTicket$/i.test(path)) return json(route, { code: 500, message: 'disabled' });
    if (/^\/Cube\/UserSearch$/i.test(path)) {
      return json(route, { code: 0, data: [{ Id: 8, DisplayName: '李四', Name: 'lisi' }] });
    }

    if (/^\/api\/Admin\/Tenant\/5$/i.test(path)) return json(route, { code: 0, data: TENANT });
    if (/^\/api\/Admin\/Role$/i.test(path)) {
      return json(route, { code: 0, data: ROLES, page: { totalCount: ROLES.length, pageIndex: 1, pageSize: 200 } });
    }
    if (/^\/api\/Admin\/TenantUser$/i.test(path) && request.method() === 'GET') {
      const tenantId = Number(url.searchParams.get('tenantId') ?? 0);
      const rows = tenantId === 5 ? state.members : [];
      return json(route, { code: 0, data: rows, page: { totalCount: rows.length, pageIndex: 1, pageSize: 200 } });
    }
    if (/^\/api\/Admin\/TenantUser\/AddMember$/i.test(path)) {
      const userId = Number(url.searchParams.get('userId') ?? 0);
      state.members.push({ id: 13, userId, userName: '李四', roleNames: '租户', enable: true, createTime: '2026-01-03' });
      return json(route, { code: 0, data: { id: 13 }, message: 'Added' });
    }
    if (/^\/api\/Admin\/TenantUser\/ToggleMember$/i.test(path)) {
      const id = Number(url.searchParams.get('id') ?? 0);
      const enable = url.searchParams.get('enable') === 'true';
      const row = state.members.find((item) => item.id === id);
      if (row) row.enable = enable;
      return json(route, { code: 0, data: true });
    }
    if (/^\/api\/Admin\/TenantUser\/RemoveMember$/i.test(path)) {
      const id = Number(url.searchParams.get('id') ?? 0);
      state.members = state.members.filter((item) => item.id !== id);
      return json(route, { code: 0, data: true });
    }

    state.unexpected.push(`${request.method()} ${path}`);
    return json(route, { code: 404, message: `unmocked ${path}` }, 404);
  });
  return state;
}

const memberRow = (page: Page, text: string) => page.locator('[data-testid="member-table"] tbody tr', { hasText: text });

test.describe('SPA-63r 成员管理专用页', () => {
  test('没有 tenantId：给出说明与返回入口，不发成员请求', async ({ page }) => {
    const state = await setup(page);
    await page.goto('/Admin/TenantMembers');
    await expect(page.getByText('请选择租户')).toBeVisible();
    await expect(page.getByRole('link', { name: '返回租户列表' })).toBeVisible();
    expect(state.calls.filter((call) => /TenantUser/i.test(call.path))).toHaveLength(0);
    expect(state.unexpected).toEqual([]);
  });

  test('按 tenantId 加载成员列表，带唯一路由租户', async ({ page }) => {
    const state = await setup(page);
    await page.goto('/Admin/TenantMembers?tenantId=5');
    await expect(memberRow(page, '管理员甲')).toBeVisible();
    await expect(memberRow(page, '张三')).toBeVisible();
    const listCall = state.calls.find((call) => /\/Admin\/TenantUser$/i.test(call.path));
    expect(listCall?.search.get('tenantId')).toBe('5');
  });

  test('按用户模糊搜索后加入：提交用户编号与租户', async ({ page }) => {
    const state = await setup(page);
    await page.goto('/Admin/TenantMembers?tenantId=5');
    await expect(memberRow(page, '张三')).toBeVisible();

    const combo = page.locator('[data-testid="member-user-search"] input[role="combobox"]');
    await combo.fill('李');
    const searchCall = await page.waitForRequest((request) => request.url().includes('/Cube/UserSearch'));
    expect(new URL(searchCall.url()).searchParams.get('key')).toBe('李');
    await page.locator('.v-overlay--active [role="option"]', { hasText: /李四/ }).click();
    // 选中后回显，加入按钮才可用
    await expect(combo).toHaveValue(/李四/);
    const addButton = page.getByRole('button', { name: '加入成员' });
    await expect(addButton).toBeEnabled();

    const addResponse = page.waitForRequest((request: Request) => request.url().includes('/AddMember'));
    await addButton.click();
    const addCall = await addResponse;
    const addUrl = new URL(addCall.url());
    expect(addUrl.searchParams.get('tenantId')).toBe('5');
    expect(addUrl.searchParams.get('userId')).toBe('8');
    await expect(memberRow(page, '李四')).toBeVisible();
    expect(state.unexpected).toEqual([]);
  });

  test('启停与移除；租户管理员与本人不可移除', async ({ page }) => {
    await setup(page);
    await page.goto('/Admin/TenantMembers?tenantId=5');

    // 停用本人（userId=7，selfId=7）：移除按钮禁用，停用可用
    await expect(memberRow(page, '张三').getByRole('button', { name: '移除' })).toBeDisabled();
    await memberRow(page, '张三').getByRole('button', { name: '停用' }).click();
    await expect(memberRow(page, '张三')).toContainText('停用');
    await expect(memberRow(page, '张三').getByRole('button', { name: '启用' })).toBeVisible();

    // 租户管理员（userId=100 = managerId）：停用与移除都禁用
    await expect(memberRow(page, '管理员甲').getByRole('button', { name: '移除' })).toBeDisabled();
    await expect(memberRow(page, '管理员甲').getByRole('button', { name: '停用' })).toBeDisabled();
  });

  test('移除普通成员：确认后从列表消失', async ({ page }) => {
    const state = await setup(page);
    await page.goto('/Admin/TenantMembers?tenantId=5');
    await expect(memberRow(page, '张三')).toBeVisible();

    // 造一个普通成员（既非本人也非管理员）：直接从 mock 数据里加一行再刷新
    const addResponse = page.waitForRequest((request: Request) => request.url().includes('/AddMember'));
    await page.locator('[data-testid="member-user-search"] input[role="combobox"]').fill('李');
    await page.locator('.v-overlay--active [role="option"]', { hasText: /李四/ }).click();
    await page.getByRole('button', { name: '加入成员' }).click();
    await addResponse;
    await expect(memberRow(page, '李四')).toBeVisible();

    // 李四不是本人也不是管理员：移除按钮可用，点击后弹出确认
    const remove = memberRow(page, '李四').getByRole('button', { name: '移除' });
    await expect(remove).toBeEnabled();
    const removeResponse = page.waitForRequest((request: Request) => request.url().includes('/RemoveMember'));
    await remove.click();
    await expect(page.getByRole('dialog')).toContainText('确定将 李四 移出该租户？');
    await page.getByRole('dialog').getByRole('button', { name: '移除' }).click();
    await removeResponse;
    await expect(memberRow(page, '李四')).toHaveCount(0);
    expect(state.unexpected).toEqual([]);
  });
});
