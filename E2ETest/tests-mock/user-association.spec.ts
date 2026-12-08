import { test, expect, type Page } from '@playwright/test';

const USER = { name: 'UserId', displayName: '用户', typeName: 'Int32', itemType: 'user', nullable: true };
const OWNER = { name: 'OwnerName', displayName: '负责人', typeName: 'String', nullable: true, itemType: 'user', mapField: 'OwnerId', mapTypeName: 'Int32' };

interface MockOptions {
  mode?: 'form' | 'config';
  form?: unknown[];
  rows?: unknown[];
  data?: Record<string, unknown>;
  search?: (url: URL) => Promise<unknown> | unknown;
}

const json = (route: any, body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function meta(options: MockOptions) {
  const config = options.mode === 'config';
  const form = options.form ?? [USER];
  const result: Record<string, unknown> = {
    entity: { name: 'User', displayName: config ? '用户配置' : '用户', primaryKey: 'Id' },
    setting: { enableNavbar: false, enableFooter: false },
    addForm: form,
    editForm: form,
    detail: [],
    search: [],
    toolbar: [],
    ui: {},
  };
  if (!config) {
    result.list = [
      { name: 'Id', displayName: '编号', typeName: 'Int32', primaryKey: true },
      { name: 'UserId', displayName: '用户', typeName: 'Int32', itemType: 'user' },
    ];
  }
  return result;
}

async function mock(page: Page, options: MockOptions = {}) {
  const posted: Array<Record<string, unknown>> = [];
  const unexpected: string[] = [];
  const rows = options.rows ?? [{ Id: 5, UserId: 7 }];
  const data = options.data ?? { OwnerId: 8, OwnerName: '李四', Name: '配置值' };

  await page.addInitScript(() => {
    document.cookie = 'token=e2e-token; path=/; SameSite=Lax';
    localStorage.setItem('cube.vuetify.lang', 'zh-CN');
  });

  await page.route('**/*', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== new URL(process.env.E2E_MOCK_BASE_URL || 'http://127.0.0.1').origin) {
      unexpected.push(`BLOCKED ${url.href}`);
      return route.abort();
    }
    const path = url.pathname;
    const method = req.method();
    if (!/^\/(api|Cube|Auth|Sso|Notify)(\/|$)/.test(path)) return route.continue();

    if (path === '/Auth/LoginConfig') return json(route, { code: 0, data: {} });
    if (path === '/Cube/Site') return json(route, { code: 0, data: { name: 'E2E 魔方', features: { menuSearch: false } } });
    if (path === '/Auth/Info') return json(route, { code: 0, data: { id: 1, name: 'admin', displayName: '管理员', isSystemAdmin: true, permission: '' } });
    if (path === '/Cube/MenuTree') return json(route, { code: 0, data: [{ id: 1, name: 'User', displayName: options.mode === 'config' ? '用户配置' : '用户', parentId: 0, url: '/Admin/User', icon: 'mdi-account', visible: true, permissions: {}, children: [] }] });
    if (path === '/Notify/Count') return json(route, { code: 0, data: { count: 0 } });
    if (path === '/Notify/Recent') return json(route, { code: 0, data: [] });
    if (path === '/Notify/StreamTicket') return json(route, { code: 500, message: 'disabled' });
    if (path === '/api/Admin/User/meta') return json(route, { code: 0, data: meta(options) });
    if (path === '/api/Admin/User/charts') return json(route, { code: 0, data: [] });
    if (path === '/api/Admin/User' && method === 'GET') {
      if (options.mode === 'config') return json(route, { code: 0, data });
      return json(route, { code: 0, data: rows, page: { totalCount: rows.length, pageIndex: 1, pageSize: 20 } });
    }
    if (
      (path === '/api/Admin/User' && (method === 'POST' || method === 'PUT')) ||
      (/^\/api\/Admin\/User\/\d+$/.test(path) && method === 'PUT')
    ) {
      posted.push((req.postDataJSON() ?? {}) as Record<string, unknown>);
      return json(route, { code: 0, data: { Id: 6 } });
    }
    if (path === '/Cube/UserSearch') {
      if (options.search) {
        try { return json(route, { code: 0, data: await options.search(url) }); }
        catch { return json(route, { code: 500, message: 'search failed' }, 500); }
      }
      return json(route, { code: 0, data: [{ Id: 7, Name: '张三', DisplayName: '张三', Code: 'zhangsan' }, { Id: 8, Name: '李四', Code: 'lisi' }] });
    }
    unexpected.push(`${method} ${path}${url.search}`);
    return json(route, { code: 404, message: `unmocked ${method} ${path}` }, 404);
  });

  return { posted, unexpected };
}

function visibleOption(page: Page, text: RegExp) {
  return page.locator('.v-overlay--active [role="option"]', { hasText: text });
}

for (const item of [
  { title: '初值 0', row: { Id: 5, UserId: 0 } },
  { title: '初值 null', row: { Id: 5, UserId: null } },
  { title: '初值有效 ID', row: { Id: 5, UserId: 7 } },
]) {
  test(`实体编辑 PUT：${item.title}未触碰不提交用户关联键`, async ({ page }) => {
    const { posted, unexpected } = await mock(page, { form: [USER], rows: [item.row] });
    await page.goto('/Admin/User');
    await page.getByRole('button', { name: '编辑' }).click();
    const dialog = page.locator('[role="dialog"]');
    await dialog.getByRole('button', { name: '确定' }).click();
    await expect.poll(() => posted.length).toBe(1);
    expect(posted[0]).toEqual({ Id: 5 });
    expect(unexpected).toEqual([]);
  });
}

test('配置映射初值空串：选人再清空精确恢复空串并保存其他设置', async ({ page }) => {
  const { posted, unexpected } = await mock(page, {
    mode: 'config',
    form: [OWNER, { name: 'Name', displayName: '名称', typeName: 'String' }],
    data: { OwnerId: '', Name: '配置值' },
  });
  await page.goto('/Admin/User');
  await expect(page.locator('.v-card-title', { hasText: '用户配置' })).toBeVisible();
  const combo = page.locator('input[role="combobox"]').first();
  await combo.click();
  await combo.fill('张');
  await visibleOption(page, /张三/).click();
  await expect(combo).toHaveValue(/张三/);
  await page.getByRole('button', { name: '清除', exact: true }).click();
  await page.getByRole('button', { name: '保存' }).click();
  await expect.poll(() => posted.length).toBe(1);
  expect(posted[0]).toEqual({ OwnerId: '', Name: '配置值' });
  await expect(page.locator('.v-card .v-alert')).toHaveCount(0);
  expect(unexpected).toEqual([]);
});

test('配置映射初值 null 未触碰：不提示清空错误并原样保存', async ({ page }) => {
  const { posted, unexpected } = await mock(page, {
    mode: 'config',
    form: [OWNER, { name: 'Name', displayName: '名称', typeName: 'String' }],
    data: { OwnerId: null, Name: '配置值' },
  });
  await page.goto('/Admin/User');
  await expect(page.locator('body')).not.toContainText('无法确定关联键是否可空');
  await page.getByRole('button', { name: '保存' }).click();
  await expect.poll(() => posted.length).toBe(1);
  expect(posted[0]).toEqual({ OwnerId: null, Name: '配置值' });
  expect(unexpected).toEqual([]);
});

test('配置映射初值数字 0：选人再清空精确恢复数字 0', async ({ page }) => {
  const { posted, unexpected } = await mock(page, {
    mode: 'config',
    form: [OWNER, { name: 'Name', displayName: '名称', typeName: 'String' }],
    data: { OwnerId: 0, Name: '配置值' },
  });
  await page.goto('/Admin/User');
  const combo = page.locator('input[role="combobox"]').first();
  await combo.click();
  await combo.fill('张');
  await visibleOption(page, /张三/).click();
  await expect(combo).toHaveValue(/张三/);
  await page.getByRole('button', { name: '清除', exact: true }).click();
  await page.getByRole('button', { name: '保存' }).click();
  await expect.poll(() => posted.length).toBe(1);
  expect(posted[0]).toEqual({ OwnerId: 0, Name: '配置值' });
  await expect(page.locator('.v-card .v-alert')).toHaveCount(0);
  expect(unexpected).toEqual([]);
});

test('配置映射初值 null：选人再清空精确恢复 null', async ({ page }) => {
  const { posted, unexpected } = await mock(page, {
    mode: 'config',
    form: [OWNER, { name: 'Name', displayName: '名称', typeName: 'String' }],
    data: { OwnerId: null, Name: '配置值' },
  });
  await page.goto('/Admin/User');
  const combo = page.locator('input[role="combobox"]').first();
  await combo.click();
  await combo.fill('张');
  await visibleOption(page, /张三/).click();
  await expect(combo).toHaveValue(/张三/);
  await page.getByRole('button', { name: '清除', exact: true }).click();
  await page.getByRole('button', { name: '保存' }).click();
  await expect.poll(() => posted.length).toBe(1);
  expect(posted[0]).toEqual({ OwnerId: null, Name: '配置值' });
  await expect(page.locator('.v-card .v-alert')).toHaveCount(0);
  expect(unexpected).toEqual([]);
});
test('配置映射原关联 8 清空：阻止且不发 PUT', async ({ page }) => {
  const { posted, unexpected } = await mock(page, { mode: 'config', form: [OWNER] });
  await page.goto('/Admin/User');
  const combo = page.locator('input[role="combobox"]').first();
  await expect(combo).toHaveValue(/李四/);
  await page.getByRole('button', { name: '清除', exact: true }).click();
  await page.getByRole('button', { name: '保存' }).click();
  await expect(page.locator('.v-card .v-alert')).toContainText('无法确定关联键是否可空，不能清空负责人');
  expect(posted).toEqual([]);
  expect(unexpected).toEqual([]);
});

test('点击建议后 search 事件返回空也不丢名称', async ({ page }) => {
  const { unexpected } = await mock(page, {
    form: [USER],
    search: async (url) => {
      const key = url.searchParams.get('key') ?? '';
      if (key === '张') return [{ Id: 7, Name: '张三', DisplayName: '张三', Code: 'zhangsan' }];
      if (key.includes('张三')) { await sleep(800); return []; }
      return [{ Id: 7, Name: '张三', DisplayName: '张三', Code: 'zhangsan' }, { Id: 8, Name: '李四', Code: 'lisi' }];
    },
  });
  await page.goto('/Admin/User');
  await page.getByRole('button', { name: '新增' }).click();
  const dialog = page.locator('[role="dialog"]');
  const combo = dialog.locator('input[role="combobox"]').first();
  await combo.click();
  await combo.fill('张');
  await visibleOption(page, /张三/).click();
  await expect(combo).toHaveValue(/张三/);
  await page.waitForTimeout(1000);
  await expect(combo).toHaveValue(/张三/);
  expect(unexpected).toEqual([]);
});