/**
 * SPA-63 租户成员入口与作用域保护（Vuetify 皮肤，全接口 mock）。
 *
 * 不启动真实后端。覆盖：租户列表「成员」入口、成员页参数清洗（只发唯一路由 tenantId）、
 * 删除全部门禁、换租户（含 A→B→A）后旧确认/旧详情/旧列表/旧批处理/旧导出作废、分页从 1 开始，
 * 以及普通实体页回归（URL tenantId、表单 TenantId 保持原有行为）。
 * 时序用例用受控放行（请求到达后才放行响应）+ 可观察 UI 状态，不依赖固定延时。
 * 前端保护只负责发对参数、不串页面，不替代服务端授权。
 */
import { expect, test, type Download, type Page, type Response } from '@playwright/test';
import { createGate, baseOrigin, json, type Gate } from './mock-helpers';

interface LogEntry {
  method: string;
  path: string;
  search: URLSearchParams;
  headers: Record<string, string>;
}

interface Hold {
  match: (entry: LogEntry) => boolean;
  gate: Gate;
  used: boolean;
}

const FIELD_ID = { name: 'Id', displayName: '编号', typeName: 'Int32', primaryKey: true };

function listMeta(entity: string, displayName: string, extraList: unknown[] = [], extraSearch: unknown[] = []) {
  const list = [FIELD_ID, { name: 'TenantName', displayName: '租户', typeName: 'String' }, { name: 'UserName', displayName: '用户', typeName: 'String' }, ...extraList];
  return {
    entity: { name: entity, displayName, primaryKey: 'Id' },
    setting: { enableNavbar: true, enableFooter: false },
    list,
    search: [
      { name: 'q', displayName: '关键字', typeName: 'String', kind: 'keyword' },
      { name: 'TenantId', displayName: '租户编号', typeName: 'Int32' },
      ...extraSearch,
    ],
    addForm: [{ name: 'Remark', displayName: '备注', typeName: 'String' }],
    editForm: [{ name: 'Remark', displayName: '备注', typeName: 'String' }],
    detail: [FIELD_ID, { name: 'UserName', displayName: '用户', typeName: 'String' }, { name: 'Remark', displayName: '备注', typeName: 'String' }],
    toolbar: [],
    ui: {},
  };
}

/** 后端 TenantUserController.Search 不读取 DepartmentId，却可能仍出现在 /meta 的搜索字段里 */
const DEPARTMENT_SEARCH = { name: 'DepartmentId', displayName: '部门编号', typeName: 'Int32' };

const metas: Record<string, unknown> = {
  tenantuser: listMeta('TenantUser', '租户关系', [], [DEPARTMENT_SEARCH]),
  useronline: listMeta('UserOnline', '在线用户'),
  tenant: {
    ...listMeta('Tenant', '租户', [{ name: 'Members', displayName: '成员', typeName: 'String', url: '/Admin/TenantUser?tenantId={Id}', target: '_self' }]),
    search: [],
  },
};

interface MockOptions {
  /** /Auth/Info 里的当前租户与可切换租户 */
  info?: { tenantId?: number; tenantCode?: string; tenantName?: string; tenants?: Array<{ id: number; code: string; name: string }> };
  /** 浏览器里仍保存的旧租户编码（登录页或切换器写入的 X-Tenant 来源），仅首次加载写入 */
  storedTenant?: string;
}

interface MockApi {
  log: LogEntry[];
  unexpected: string[];
  downloads: Download[];
  /** 为下一个匹配的请求安排受控放行 */
  hold(match: (entry: LogEntry) => boolean): Gate;
}

async function setup(page: Page, options: MockOptions = {}): Promise<MockApi> {
  const log: LogEntry[] = [];
  const unexpected: string[] = [];
  const downloads: Download[] = [];
  const holds: Hold[] = [];
  let seq = 0;
  page.on('download', (download) => downloads.push(download));

  await page.addInitScript(
    ({ stored }) => {
      document.cookie = 'token=e2e-token; path=/; SameSite=Lax';
      localStorage.setItem('cube.vuetify.lang', 'zh-CN');
      // 旧租户编码只在首次加载写入，之后由用例自行改写
      if (stored && !sessionStorage.getItem('cube.tenant-init')) {
        localStorage.setItem('cube.vuetify.tenant', stored);
        sessionStorage.setItem('cube.tenant-init', '1');
      }
    },
    { stored: options.storedTenant ?? '' },
  );

  await page.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== baseOrigin) {
      unexpected.push(`BLOCKED ${url.href}`);
      return route.abort();
    }
    const path = url.pathname;
    if (!/^\/(api|Cube|Auth|Sso|Notify|Mfa|Ai)(\/|$)/i.test(path)) return route.continue();

    if (/^\/Auth\/LoginConfig$/i.test(path)) return json(route, { code: 0, data: {} });
    if (/^\/Cube\/Site$/i.test(path)) return json(route, { code: 0, data: { name: '成员 Mock', features: { menuSearch: false } } });
    if (/^\/Auth\/Info$/i.test(path)) {
      const info = options.info ?? {};
      return json(route, {
        code: 0,
        data: { id: 1, name: 'admin', displayName: '管理员', isSystemAdmin: true, permission: '', enableTenant: true, tenantId: info.tenantId ?? 0, tenantCode: info.tenantCode ?? '', tenantName: info.tenantName ?? '', tenants: info.tenants ?? [] },
      });
    }
    if (/^\/Cube\/MenuTree$/i.test(path)) return json(route, { code: 0, data: [] });
    if (/^\/Notify\/Count$/i.test(path)) return json(route, { code: 0, data: { count: 0 } });
    if (/^\/Notify\/Recent$/i.test(path)) return json(route, { code: 0, data: [] });
    if (/^\/Notify\/StreamTicket$/i.test(path)) return json(route, { code: 500, message: 'disabled' });

    const match = /^\/api\/Admin\/(TenantUser|UserOnline|Tenant)(\/[^/]+)?\/?$/i.exec(path);
    if (!match) {
      unexpected.push(`${request.method()} ${path}${url.search}`);
      return json(route, { code: 404, message: `unmocked ${path}` }, 404);
    }
    const entity = match[1].toLowerCase();
    const sub = (match[2] ?? '').slice(1).toLowerCase();
    const method = request.method();
    const entry: LogEntry = { method, path: path.toLowerCase(), search: url.searchParams, headers: await request.allHeaders() };
    log.push(entry);

    const hold = holds.find((item) => !item.used && item.match(entry));
    if (hold) {
      hold.used = true;
      await hold.gate.hold();
    }

    if (sub === 'meta') return json(route, { code: 0, data: metas[entity] });
    if (sub === 'charts') return json(route, { code: 0, data: [] });
    if (sub === 'export') {
      return route.fulfill({ status: 200, headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'content-disposition': `attachment; filename="${entity}.xlsx"` }, body: 'xlsx-bytes' });
    }
    if (method === 'GET' && !sub) {
      const tenantKey = [...url.searchParams.keys()].find((key) => key.toLowerCase() === 'tenantid');
      const tid = Number(tenantKey ? url.searchParams.get(tenantKey) : 0) || 0;
      const pageIndex = Number(url.searchParams.get('pageIndex') ?? 1) || 1;
      seq++;
      if (entity === 'tenant') {
        return json(route, { code: 0, data: [{ Id: 5, TenantName: '租户五', UserName: '', Members: '成员' }, { Id: 6, TenantName: '租户六', UserName: '', Members: '成员' }], page: { totalCount: 2, pageIndex: 1, pageSize: 20 } });
      }
      const rows = [1, 2, 3].map((index) => ({ Id: tid * 100 + index, TenantName: `租户${tid}`, UserName: `u${tid}-p${pageIndex}-${index}` }));
      return json(route, { code: 0, data: rows, page: { totalCount: 45, pageIndex, pageSize: 20 }, seq });
    }
    if (method === 'GET' && sub) {
      return json(route, { code: 0, data: { Id: Number(sub), UserName: `detail-user-${sub}`, Remark: `detail-of-${sub}` } });
    }
    return json(route, { code: 0, data: true, message: 'ok' });
  });

  return {
    log,
    unexpected,
    downloads,
    hold(match) {
      const gate = createGate();
      holds.push({ match, gate, used: false });
      return gate;
    },
  };
}

const entityCalls = (api: MockApi, entity: string, predicate: (entry: LogEntry) => boolean = () => true) =>
  api.log.filter((entry) => entry.path.startsWith(`/api/admin/${entity}`) && predicate(entry));

const listCalls = (api: MockApi, entity: string) => entityCalls(api, entity, (entry) => entry.method === 'GET' && entry.path === `/api/admin/${entity}`);

/** 请求里所有 TenantId 大小写变体键 */
const tenantKeys = (entry: LogEntry) => [...entry.search.keys()].filter((key) => key.toLowerCase() === 'tenantid');

/** 路由内跳转（不整页刷新），用于同路由换租户 */
async function routerPush(page: Page, target: string) {
  await page.evaluate(async (to) => {
    const app = (document.querySelector('#app') as unknown as { __vue_app__: { config: { globalProperties: { $router: { push(to: string): Promise<unknown> } } } } }).__vue_app__;
    await app.config.globalProperties.$router.push(to);
  }, target);
}

/** 响应完成后再等两帧：确保该响应对应的前端回调已执行，避免用固定延时 */
async function settle(page: Page, response: Response) {
  await response.finished();
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

const firstRowButton = (page: Page, name: string) => page.locator('tbody tr').first().getByRole('button', { name });
const toasts = (page: Page) => page.locator('.app-toast .v-alert');
/** 立即断言当前没有任何轻提示：提示是回调里同步产生的，用不重试的断言才能抓到旧回调的副作用 */
const expectNoToast = async (page: Page) => expect(await toasts(page).count()).toBe(0);
const tenantField = (page: Page) => page.getByRole('textbox', { name: '租户编号' });
const memberRow = (page: Page, text: string) => page.locator('tbody tr', { hasText: text });

test.describe('SPA-63 租户成员入口与参数', () => {
  test('租户列表「成员」入口带入租户编号进入 /Admin/TenantUser，meta 与列表只带唯一路由租户', async ({ page }) => {
    const api = await setup(page);
    await page.goto('/Admin/Tenant');
    await page.getByRole('row', { name: /租户五/ }).getByRole('link', { name: '成员' }).click();
    await expect(page).toHaveURL(/\/Admin\/TenantUser\?tenantId=5$/);
    await expect(page.getByText('u5-p1-1')).toBeVisible();

    const calls = entityCalls(api, 'tenantuser');
    expect(calls.length).toBeGreaterThan(0);
    for (const entry of calls) expect(tenantKeys(entry).map((key) => entry.search.get(key))).toEqual(['5']);
    expect(listCalls(api, 'tenantuser')).toHaveLength(1);
    // 租户由路由决定：搜索区不再提供 TenantId 条件
    await expect(tenantField(page)).toHaveCount(0);
    expect(api.unexpected).toEqual([]);
  });

  test('冲突的 TenantId 大小写变体被清洗，搜索/排序/分页/导出都只带唯一路由租户', async ({ page }) => {
    const api = await setup(page);
    await page.goto('/Admin/TenantUser?tenantId=5&TenantId=9&TENANTID=8');
    await expect(page.getByText('u5-p1-1')).toBeVisible();

    await page.getByPlaceholder('请输入关键字').fill('abc');
    await page.getByRole('button', { name: '搜索' }).click();
    await expect(page.getByText('u5-p1-1')).toBeVisible();
    await page.locator('.v-pagination__item', { hasText: /^2$/ }).click();
    await expect(page.getByText('u5-p2-1')).toBeVisible();
    await page.getByRole('columnheader', { name: /用户/ }).click();
    await expect.poll(() => listCalls(api, 'tenantuser').some((entry) => entry.search.has('sort'))).toBe(true);

    const exportRequest = page.waitForRequest((request) => /\/export/i.test(request.url()));
    await page.getByRole('button', { name: '高级', exact: true }).click();
    await page.locator('.v-overlay--active .advanced-list').getByText(/Excel/i).first().click();
    await exportRequest;

    for (const entry of entityCalls(api, 'tenantuser')) expect(tenantKeys(entry).map((key) => entry.search.get(key))).toEqual(['5']);
    const searched = listCalls(api, 'tenantuser').find((entry) => entry.search.get('q') === 'abc');
    expect(searched?.search.get('pageIndex')).toBeNull();
    expect(api.unexpected).toEqual([]);
  });

  test('混合大小写与结尾斜杠的成员路径仍启用租户作用域', async ({ page }) => {
    const api = await setup(page);
    await page.goto('/admin/TENANTUSER/?tenantId=5&TenantId=9');
    await expect(page.getByText('u5-p1-1')).toBeVisible();
    await expect(tenantField(page)).toHaveCount(0);
    for (const entry of entityCalls(api, 'tenantuser')) expect(tenantKeys(entry).map((key) => entry.search.get(key))).toEqual(['5']);
    // 删除全部门禁同样生效
    await expect(page.getByRole('button', { name: '删除全部' })).toBeDisabled();
  });

  test('删除全部：仅路由租户、分页、排序不算业务条件；有关键字后只发送业务条件与唯一路由租户', async ({ page }) => {
    const api = await setup(page);
    await page.goto('/Admin/TenantUser?tenantId=5');
    await expect(page.getByText('u5-p1-1')).toBeVisible();
    const deleteAll = page.getByRole('button', { name: '删除全部' });
    await expect(deleteAll).toBeDisabled();

    await page.locator('.v-pagination__item', { hasText: /^2$/ }).click();
    await expect(page.getByText('u5-p2-1')).toBeVisible();
    await page.getByRole('columnheader', { name: /用户/ }).click();
    await expect.poll(() => listCalls(api, 'tenantuser').some((entry) => entry.search.has('sort'))).toBe(true);
    await expect(deleteAll).toBeDisabled();

    await page.getByPlaceholder('请输入关键字').fill('abc');
    await expect(deleteAll).toBeEnabled();
    await deleteAll.click();
    const dialog = page.locator('[role="dialog"]', { hasText: '当前查询条件' });
    await expect(dialog.locator('pre')).toContainText('"q": "abc"');
    await expect(dialog.locator('pre')).toContainText('"tenantId": 5');

    const deleted = page.waitForRequest((request) => request.method() === 'DELETE');
    await dialog.getByRole('button', { name: '删除全部' }).click();
    const request = await deleted;
    const url = new URL(request.url());
    expect(url.searchParams.get('q')).toBe('abc');
    expect([...url.searchParams.keys()].filter((key) => key.toLowerCase() === 'tenantid')).toEqual(['tenantId']);
    expect(url.searchParams.get('tenantId')).toBe('5');
    expect(url.searchParams.has('ids')).toBe(false);
  });

  test('同路由换租户在成员页重置：关键字清空、分页回第 1 页，并重新加载元数据与列表', async ({ page }) => {
    const api = await setup(page);
    await page.goto('/Admin/TenantUser?tenantId=5');
    await expect(page.getByText('u5-p1-1')).toBeVisible();
    await page.getByPlaceholder('请输入关键字').fill('kw');
    await page.locator('.v-pagination__item', { hasText: /^2$/ }).click();
    await expect(page.getByText('u5-p2-1')).toBeVisible();

    await routerPush(page, '/Admin/TenantUser?tenantId=6');
    await expect(page.getByText('u6-p1-1')).toBeVisible();
    await expect(page.getByPlaceholder('请输入关键字')).toHaveValue('');
    await expect(page.locator('.v-pagination__item--is-active')).toHaveText('1');
    const lastList = listCalls(api, 'tenantuser').at(-1)!;
    expect(lastList.search.get('tenantId')).toBe('6');
    // 分页从 1 开始：不带 pageIndex，也没有沿用旧关键字
    expect(lastList.search.get('pageIndex')).toBeNull();
    expect(lastList.search.has('q')).toBe(false);
    // 元数据按实体缓存，换租户不需要重复请求；列表必须重新加载
    expect(listCalls(api, 'tenantuser')).toHaveLength(3);
  });
});

test.describe('SPA-63 换租户后旧操作作废', () => {
  test('旧删除确认：换到 B 关闭确认框，A→B→A 也不会复活，且不发出 DELETE', async ({ page }) => {
    const api = await setup(page);
    await page.goto('/Admin/TenantUser?tenantId=5');
    await expect(page.getByText('u5-p1-1')).toBeVisible();
    await firstRowButton(page, '删除').click();
    await expect(page.getByText('确定要删除此记录吗？')).toBeVisible();

    await routerPush(page, '/Admin/TenantUser?tenantId=6');
    await expect(page.getByText('u6-p1-1')).toBeVisible();
    await expect(page.getByText('确定要删除此记录吗？')).toBeHidden();
    await routerPush(page, '/Admin/TenantUser?tenantId=5');
    await expect(page.getByText('u5-p1-1')).toBeVisible();
    await expect(page.getByText('确定要删除此记录吗？')).toBeHidden();
    expect(api.log.filter((entry) => entry.method === 'DELETE')).toEqual([]);
  });

  test('旧批量删除确认：换租户后关闭并清空选择，不发出 DELETE', async ({ page }) => {
    const api = await setup(page);
    await page.goto('/Admin/TenantUser?tenantId=5');
    await expect(page.getByText('u5-p1-1')).toBeVisible();
    await page.locator('tbody tr input[type="checkbox"]').nth(0).check();
    await page.locator('tbody tr input[type="checkbox"]').nth(1).check();
    await page.locator('.batch-bar').getByRole('button', { name: '批量删除' }).click();
    await expect(page.getByText('确定删除选中的 2 条记录？')).toBeVisible();

    await routerPush(page, '/Admin/TenantUser?tenantId=6');
    await expect(page.getByText('u6-p1-1')).toBeVisible();
    await expect(page.getByText(/确定删除选中的/)).toBeHidden();
    await expect(page.locator('.batch-bar')).toHaveCount(0);
    expect(api.log.filter((entry) => entry.method === 'DELETE')).toEqual([]);
  });

  test('旧详情回填：A 详情延迟返回时已切到 B，不覆盖 B 打开的详情', async ({ page }) => {
    const api = await setup(page);
    await page.goto('/Admin/TenantUser?tenantId=5');
    await expect(page.getByText('u5-p1-1')).toBeVisible();

    const staleDetail = api.hold((entry) => entry.method === 'GET' && entry.path === '/api/admin/tenantuser/501');
    await memberRow(page, 'u5-p1-1').getByRole('button', { name: '详情' }).click();
    await staleDetail.arrived;
    const staleResponse = page.waitForResponse((response) => /\/api\/Admin\/TenantUser\/501/i.test(response.url()));

    await routerPush(page, '/Admin/TenantUser?tenantId=6');
    await expect(page.getByText('u6-p1-1')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    const freshDetail = api.hold((entry) => entry.method === 'GET' && entry.path === '/api/admin/tenantuser/601');
    await memberRow(page, 'u6-p1-1').getByRole('button', { name: '详情' }).click();
    await freshDetail.arrived;
    // 先放行旧租户的迟到详情：新详情仍停留在行数据，不得出现旧租户的备注
    staleDetail.release();
    await settle(page, await staleResponse);
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    // 立即断言（不重试）：旧租户的迟到详情不得已经写进新详情
    expect(await dialog.innerText()).not.toContain('detail-of-501');
    freshDetail.release();
    await expect(dialog).toContainText('detail-of-601');
  });

  test('旧列表响应：A 列表延迟返回时已切到 B，迟到的 A 数据不覆盖 B', async ({ page }) => {
    const api = await setup(page);
    const staleList = api.hold((entry) => entry.method === 'GET' && entry.path === '/api/admin/tenantuser' && entry.search.get('tenantId') === '5');
    await page.goto('/Admin/TenantUser?tenantId=5');
    await staleList.arrived;
    const staleResponse = page.waitForResponse((response) => /\/api\/Admin\/TenantUser\?.*tenantId=5/i.test(response.url()));

    await routerPush(page, '/Admin/TenantUser?tenantId=6');
    await expect(page.getByText('u6-p1-1')).toBeVisible();
    staleList.release();
    await settle(page, await staleResponse);
    expect(await page.getByText(/u5-p/).count()).toBe(0);
    await expect(page.getByText('u6-p1-1')).toBeVisible();
    await expect(page.locator('.v-skeleton-loader')).toHaveCount(0);
  });

  test('旧导出响应：A 导出延迟返回时已切到 B，不触发下载也不提示', async ({ page }) => {
    const api = await setup(page);
    await page.goto('/Admin/TenantUser?tenantId=5');
    await expect(page.getByText('u5-p1-1')).toBeVisible();

    const staleExport = api.hold((entry) => entry.path === '/api/admin/tenantuser/export');
    await page.getByRole('button', { name: '高级', exact: true }).click();
    await page.locator('.v-overlay--active .advanced-list').getByText(/Excel/i).first().click();
    await staleExport.arrived;
    const staleResponse = page.waitForResponse((response) => /\/export/i.test(response.url()));

    await routerPush(page, '/Admin/TenantUser?tenantId=6');
    await expect(page.getByText('u6-p1-1')).toBeVisible();
    staleExport.release();
    await settle(page, await staleResponse);
    await expectNoToast(page);
    expect(api.downloads).toHaveLength(0);
    // 导出请求带的是发起时的租户 5
    const exportEntry = api.log.find((entry) => entry.path === '/api/admin/tenantuser/export')!;
    expect(tenantKeys(exportEntry).map((key) => exportEntry.search.get(key))).toEqual(['5']);
  });

  test('旧批处理响应：A 批量删除在途时切到 B，返回后 B 的选择与提示不受影响', async ({ page }) => {
    const api = await setup(page);
    await page.goto('/Admin/TenantUser?tenantId=5');
    await expect(page.getByText('u5-p1-1')).toBeVisible();
    await page.locator('tbody tr input[type="checkbox"]').nth(0).check();
    await page.locator('tbody tr input[type="checkbox"]').nth(1).check();
    await page.locator('.batch-bar').getByRole('button', { name: '批量删除' }).click();

    const staleDelete = api.hold((entry) => entry.method === 'DELETE');
    await page.getByRole('dialog').getByRole('button', { name: '删除', exact: true }).click();
    await staleDelete.arrived;
    const staleResponse = page.waitForResponse((response) => response.request().method() === 'DELETE');
    const listCountBefore = listCalls(api, 'tenantuser').length;

    await routerPush(page, '/Admin/TenantUser?tenantId=6');
    await expect(page.getByText('u6-p1-1')).toBeVisible();
    await page.locator('tbody tr input[type="checkbox"]').nth(2).check();
    await expect(page.locator('.batch-bar')).toContainText('已选择 1 项');
    const listCountB = listCalls(api, 'tenantuser').length;
    expect(listCountB).toBe(listCountBefore + 1);

    staleDelete.release();
    await settle(page, await staleResponse);
    // 旧响应既不提示成功，也不清空 B 的选择，更不会触发新的列表刷新
    await expectNoToast(page);
    await expect(page.locator('.batch-bar')).toContainText('已选择 1 项');
    expect(listCalls(api, 'tenantuser')).toHaveLength(listCountB);
    // 被删除的是发起时租户 5 的数据
    const deleteEntry = api.log.find((entry) => entry.method === 'DELETE')!;
    expect(deleteEntry.search.get('tenantId')).toBe('5');
    expect(deleteEntry.search.get('ids')).toBe('501,502');
  });

  test('旧新增提交：A 提交在途时切到 B，返回后不关闭 B 打开的表单', async ({ page }) => {
    const api = await setup(page);
    await page.goto('/Admin/TenantUser?tenantId=5');
    await expect(page.getByText('u5-p1-1')).toBeVisible();
    await page.getByRole('button', { name: '新增' }).click();
    const staleSubmit = api.hold((entry) => entry.method === 'POST');
    await page.getByRole('dialog').getByRole('textbox').first().fill('from-a');
    await page.getByRole('dialog').getByRole('button', { name: '确定' }).click();
    await staleSubmit.arrived;
    const staleResponse = page.waitForResponse((response) => response.request().method() === 'POST');

    await routerPush(page, '/Admin/TenantUser?tenantId=6');
    await expect(page.getByText('u6-p1-1')).toBeVisible();
    await page.getByRole('button', { name: '新增' }).click();
    await page.getByRole('dialog').getByRole('textbox').first().fill('from-b');
    const listCountB = listCalls(api, 'tenantuser').length;

    staleSubmit.release();
    await settle(page, await staleResponse);
    // 旧提交既不提示成功、不触发新的列表刷新，也不关闭 B 打开的表单
    await expectNoToast(page);
    expect(listCalls(api, 'tenantuser')).toHaveLength(listCountB);
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('textbox').first()).toHaveValue('from-b');
  });
});

test.describe('SPA-63 普通实体页回归', () => {
  test('URL tenantId=5 与表单 TenantId=9 并存：列表/导出/删除全部都保持用户筛选，不被覆盖、无重复参数', async ({ page }) => {
    const api = await setup(page);
    await page.goto('/Admin/UserOnline?tenantId=5');
    await expect(page.getByText('u0-p1-1')).toBeVisible();
    // 首次列表没有被注入 URL 的 tenantId
    expect(tenantKeys(listCalls(api, 'useronline')[0])).toEqual([]);

    const field = tenantField(page);
    await expect(field).toBeVisible();
    await field.fill('9');
    await page.getByRole('button', { name: '搜索' }).click();
    await expect(page.getByText('u9-p1-1')).toBeVisible();
    const filtered = listCalls(api, 'useronline').at(-1)!;
    expect(tenantKeys(filtered).map((key) => filtered.search.get(key))).toEqual(['9']);

    // 仅有 TenantId 筛选时删除全部可用，并只发送用户填写的 TenantId
    const deleteAll = page.getByRole('button', { name: '删除全部' });
    await expect(deleteAll).toBeEnabled();

    const exportRequest = page.waitForRequest((request) => /\/export/i.test(request.url()));
    await page.getByRole('button', { name: '高级', exact: true }).click();
    await page.locator('.v-overlay--active .advanced-list').getByText(/Excel/i).first().click();
    const exportUrl = new URL((await exportRequest).url());
    expect([...exportUrl.searchParams.keys()].filter((key) => key.toLowerCase() === 'tenantid')).toEqual(['TenantId']);
    expect(exportUrl.searchParams.get('TenantId')).toBe('9');

    await deleteAll.click();
    const dialog = page.locator('[role="dialog"]', { hasText: '当前查询条件' });
    await expect(dialog.locator('pre')).toContainText('"TenantId": "9"');
    await expect(dialog.locator('pre')).not.toContainText('tenantId');
    const deleted = page.waitForRequest((request) => request.method() === 'DELETE');
    await dialog.getByRole('button', { name: '删除全部' }).click();
    const deleteUrl = new URL((await deleted).url());
    expect([...deleteUrl.searchParams.keys()].filter((key) => key.toLowerCase() === 'tenantid')).toEqual(['TenantId']);
    expect(deleteUrl.searchParams.get('TenantId')).toBe('9');
  });

  test('同路由 URL tenantId 变化：普通实体页不重置筛选，也不丢弃在途请求', async ({ page }) => {
    const api = await setup(page);
    await page.goto('/Admin/UserOnline?tenantId=5');
    await expect(page.getByText('u0-p1-1')).toBeVisible();
    await tenantField(page).fill('9');
    await page.getByPlaceholder('请输入关键字').fill('kw');

    const pending = api.hold((entry) => entry.method === 'GET' && entry.path === '/api/admin/useronline' && entry.search.get('TenantId') === '9');
    await page.getByRole('button', { name: '搜索' }).click();
    await pending.arrived;
    const pendingResponse = page.waitForResponse((response) => /\/api\/Admin\/UserOnline\?.*TenantId=9/i.test(response.url()));

    await routerPush(page, '/Admin/UserOnline?tenantId=7');
    // 筛选保持，且没有重新加载元数据
    await expect(tenantField(page)).toHaveValue('9');
    await expect(page.getByPlaceholder('请输入关键字')).toHaveValue('kw');
    pending.release();
    await settle(page, await pendingResponse);
    await expect(page.getByText('u9-p1-1')).toBeVisible();
    expect(entityCalls(api, 'useronline', (entry) => entry.path.endsWith('/meta'))).toHaveLength(1);
  });
});

test.describe('SPA-63 删除全部只认后端识别的条件', () => {
  test('仅填部门等后端不识别的条件仍禁用；有 q 时只发送 q 与唯一路由租户，不发送部门', async ({ page }) => {
    const api = await setup(page);
    await page.goto('/Admin/TenantUser?tenantId=5');
    await expect(page.getByText('u5-p1-1')).toBeVisible();
    const deleteAll = page.getByRole('button', { name: '删除全部' });

    await page.getByRole('textbox', { name: '部门编号' }).fill('3');
    expect(await deleteAll.isDisabled()).toBe(true);

    await page.getByPlaceholder('请输入关键字').fill('abc');
    expect(await deleteAll.isDisabled()).toBe(false);
    await deleteAll.click();
    const dialog = page.locator('[role="dialog"]', { hasText: '当前查询条件' });
    await expect(dialog.locator('pre')).toContainText('"q": "abc"');
    await expect(dialog.locator('pre')).toContainText('"tenantId": 5');
    expect(await dialog.locator('pre').innerText()).not.toMatch(/DepartmentId/i);

    const deleted = page.waitForRequest((request) => request.method() === 'DELETE');
    await dialog.getByRole('button', { name: '删除全部' }).click();
    const url = new URL((await deleted).url());
    expect([...url.searchParams.keys()].sort()).toEqual(['q', 'tenantId']);
    expect(api.unexpected).toEqual([]);
  });
});

test.describe('SPA-63 租户头冲突失败关闭', () => {
  const info = {
    tenantId: 1,
    tenantCode: 't1',
    tenantName: '租户一',
    tenants: [
      { id: 1, code: 't1', name: '租户一' },
      { id: 5, code: 't5', name: '租户五' },
    ],
  };

  test('浏览器仍保存 t1 却打开 tenantId=5 的成员页：不发任何成员接口请求，只显示冲突说明', async ({ page }) => {
    const api = await setup(page, { info, storedTenant: 't1' });
    await page.goto('/Admin/TenantUser?tenantId=5');
    await expect(page.getByText('租户上下文冲突')).toBeVisible();
    await expect(page.getByText(/当前浏览器保存的租户（t1）与成员页租户（5）不一致/)).toBeVisible();
    // 读取与写入入口都没有：没有任何成员接口请求，也没有 A 租户的数据与操作按钮
    expect(entityCalls(api, 'tenantuser')).toEqual([]);
    expect(await page.locator('tbody tr').count()).toBe(0);
    expect(await page.getByRole('button', { name: '新增' }).count()).toBe(0);
    expect(await page.getByRole('button', { name: '删除全部' }).count()).toBe(0);
    expect(api.unexpected).toEqual([]);
  });

  test('头与路由租户一致时正常加载，且请求带着该头与唯一路由租户', async ({ page }) => {
    const api = await setup(page, { info, storedTenant: 't1' });
    await page.goto('/Admin/TenantUser?tenantId=1');
    await expect(page.getByText('u1-p1-1')).toBeVisible();
    const calls = entityCalls(api, 'tenantuser');
    expect(calls.length).toBeGreaterThan(0);
    for (const entry of calls) {
      expect(entry.headers['x-tenant']).toBe('t1');
      expect(tenantKeys(entry).map((key) => entry.search.get(key))).toEqual(['1']);
    }
  });

  test('加载后旧租户编码被改成别的租户：写操作与删除全部被拦截并提示，刷新后页面改为冲突说明', async ({ page }) => {
    const api = await setup(page, { info, storedTenant: 't1' });
    await page.goto('/Admin/TenantUser?tenantId=1');
    await expect(page.getByText('u1-p1-1')).toBeVisible();
    const callsBefore = entityCalls(api, 'tenantuser').length;

    await page.getByPlaceholder('请输入关键字').fill('abc');
    await page.evaluate(() => localStorage.setItem('cube.vuetify.tenant', 't2'));

    // 删除全部
    await page.getByRole('button', { name: '删除全部' }).click();
    const allDialog = page.locator('[role="dialog"]', { hasText: '当前查询条件' });
    await allDialog.getByRole('button', { name: '删除全部' }).click();
    await expect(page.locator('.app-toast .v-alert', { hasText: '不一致' })).toHaveCount(1);
    await page.locator('.app-toast .v-alert').getByRole('button').click();
    await expect(page.locator('.app-toast .v-alert')).toHaveCount(0);
    await allDialog.getByRole('button', { name: '取消' }).click();

    // 单条删除
    await firstRowButton(page, '删除').click();
    await page.getByRole('dialog').getByRole('button', { name: '删除', exact: true }).click();
    await expect(page.locator('.app-toast .v-alert', { hasText: '不一致' })).toHaveCount(1);
    await page.getByRole('dialog').getByRole('button', { name: '取消' }).click();

    // 请求都被拦在发出之前
    expect(api.log.filter((entry) => entry.method === 'DELETE')).toEqual([]);
    expect(entityCalls(api, 'tenantuser')).toHaveLength(callsBefore);

    // 读取同样失败关闭：刷新后不再展示旧数据，只给出冲突说明
    await page.getByRole('button', { name: '刷新' }).first().click();
    await expect(page.getByText('租户上下文冲突')).toBeVisible();
    expect(await page.locator('tbody tr').count()).toBe(0);
    expect(entityCalls(api, 'tenantuser')).toHaveLength(callsBefore);
  });
});
