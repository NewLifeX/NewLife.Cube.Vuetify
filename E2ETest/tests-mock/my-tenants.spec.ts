/**
 * SPA-12 我的租户（Vuetify 皮肤，全接口 mock）。
 *
 * 不启动真实后端：/Auth、/Cube、/Notify、/Admin 全部由 page.route 截获。
 * mock 用真实的 HttpOnly 租户 Cookie，并用 request.allHeaders() 读取 Cookie，
 * 按后端优先级 X-Tenant > X-Tenant-Id > Cookie 解析当前租户；/Auth/Info.tenants 只含 GetSwitchable 结果。
 */
import { expect, test, type Page, type Request } from '@playwright/test';
import { cookieValue, createGate, baseOrigin, json, type Gate } from './mock-helpers';

interface SwitchCall {
  method: string;
  url: string;
  postData: string | null;
  headers: Record<string, string>;
}

interface ResolvedRequest {
  path: string;
  tenantId: number;
  /** 解析来源：header（X-Tenant）> header-id（X-Tenant-Id）> query（tenantId 查询参数）> cookie */
  source: 'header' | 'header-id' | 'query' | 'cookie' | 'none';
  headerTenant: string;
  headerTenantId: string;
  queryTenantId: string;
  cookieTenant: string;
}

type SwitchMode = 'ok' | 'http400' | 'http403' | 'http500' | 'business' | 'network' | 'http401' | 'business401' | 'business-string-401' | InvalidSwitchMode;
/** 切换响应形态不合约定：都不能算成功 */
type InvalidSwitchMode = 'html' | 'no-content' | 'empty-body' | 'json-null' | 'data-false' | 'no-data' | 'data-string';
type LoadMode = 'ok' | 'http500' | 'network' | InvalidLoadMode;
/** /Auth/Tenants 响应形态不合约定：都按加载失败，不能显示成"暂无租户"或"未开启多租户" */
type InvalidLoadMode = 'html' | 'no-content' | 'empty-body' | 'json-null' | 'no-items' | 'items-null' | 'bad-item' | 'no-enable-flag' | 'no-current-tenant-id' | 'no-system-admin-flag';

interface MockState {
  isSystemAdmin: boolean;
  enableTenant: boolean;
  switchMode: SwitchMode;
  loadMode: LoadMode;
  switchCalls: SwitchCall[];
  resolved: ResolvedRequest[];
  /** 切换请求自身按真实优先级解析出的租户 */
  switchResolved: ResolvedRequest[];
  tenantRequests: number;
  unexpected: string[];
  /** 设置后，切换请求到达即挂起，直到放行 */
  switchGate?: Gate;
  /** 覆盖 /Auth/Info.tenants 的租户编号（默认按 GetSwitchable 规则） */
  infoTenantIds?: number[];
}

const TENANT_COOKIE = 'TenantId-VuetifyMock';
const MOCK_HOST = new URL(process.env.E2E_MOCK_BASE_URL || 'http://127.0.0.1').hostname;

/** 13 条成员关系：超过表格默认 10 条；第 3 条成员停用但租户启用，第 4 条租户停用 */
const tenantItems = Array.from({ length: 13 }, (_, index) => {
  const tenantId = index + 1;
  const label = String(tenantId).padStart(2, '0');
  return {
    tenantId,
    code: `t${tenantId}`,
    name: `租户${label}`,
    enable: tenantId !== 3,
    tenantEnable: tenantId !== 4,
    roleNames: tenantId === 3 || tenantId === 4 ? '访客' : '管理员',
    joinTime: `2026-01-${String(tenantId).padStart(2, '0')}T00:00:00`,
  };
});

function tenantById(tenantId: number) {
  if (tenantId === 99) return { code: 'ext', name: '非成员租户' };
  return tenantItems.find((item) => item.tenantId === tenantId) ?? { code: '', name: '' };
}

/** 与 TenantMembershipHelper 一致：租户启用，且系统管理员或成员启用 */
function canSwitch(item: (typeof tenantItems)[number], state: MockState): boolean {
  return item.tenantEnable && (state.isSystemAdmin || item.enable);
}

/**
 * 模拟后端租户解析：X-Tenant 头 > X-Tenant-Id 头 > 查询参数 tenantId > Cookie（名称 TenantId-{系统名}）。
 * 必须用 allHeaders 才能读到 Cookie。
 */
async function resolveTenant(request: Request): Promise<Omit<ResolvedRequest, 'path'>> {
  const headers = await request.allHeaders();
  const headerTenant = (headers['x-tenant'] || '').trim();
  const headerTenantId = (headers['x-tenant-id'] || '').trim();
  const queryTenantId = (new URL(request.url()).searchParams.get('tenantId') ?? '').trim();
  const cookieTenant = cookieValue(headers['cookie'], TENANT_COOKIE);
  const base = { headerTenant, headerTenantId, queryTenantId, cookieTenant };
  if (headerTenant) {
    const hit = [...tenantItems.map((item) => ({ id: item.tenantId, code: item.code })), { id: 99, code: 'ext' }].find((item) => item.code.toLowerCase() === headerTenant.toLowerCase());
    return { ...base, tenantId: hit ? hit.id : -1, source: 'header' };
  }
  if (headerTenantId) return { ...base, tenantId: Number(headerTenantId), source: 'header-id' };
  if (queryTenantId) return { ...base, tenantId: Number(queryTenantId), source: 'query' };
  if (cookieTenant) return { ...base, tenantId: Number(cookieTenant), source: 'cookie' };
  return { ...base, tenantId: 0, source: 'none' };
}

async function setup(page: Page, options: Partial<Pick<MockState, 'isSystemAdmin' | 'enableTenant' | 'switchMode' | 'loadMode'>> & { initialTenantId?: number; oldTenantCode?: string } = {}) {
  const state: MockState = {
    isSystemAdmin: options.isSystemAdmin ?? false,
    enableTenant: options.enableTenant ?? true,
    switchMode: options.switchMode ?? 'ok',
    loadMode: options.loadMode ?? 'ok',
    switchCalls: [],
    resolved: [],
    switchResolved: [],
    tenantRequests: 0,
    unexpected: [],
  };
  const initialTenantId = options.initialTenantId ?? 1;
  const oldTenantCode = options.oldTenantCode ?? 't1';

  await page.context().addCookies([{ name: TENANT_COOKIE, value: String(initialTenantId), domain: MOCK_HOST, path: '/', httpOnly: true, sameSite: 'Lax' }]);
  await page.addInitScript(
    ({ code }) => {
      document.cookie = 'token=e2e-token; path=/; SameSite=Lax';
      localStorage.setItem('cube.vuetify.lang', 'zh-CN');
      // 首次加载写入旧租户头来源；刷新后不再回填，避免掩盖"切换后旧头未清"的问题
      if (!sessionStorage.getItem('cube.tenant-init')) {
        if (code) localStorage.setItem('cube.vuetify.tenant', code);
        sessionStorage.setItem('cube.tenant-init', '1');
      }
    },
    { code: oldTenantCode },
  );

  await page.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== baseOrigin) {
      // 任何非基址 origin 的请求一律拒绝并记录，用例末尾的 unexpected 断言会暴露它
      state.unexpected.push(`BLOCKED ${url.href}`);
      return route.abort();
    }
    const path = url.pathname;
    if (!/^\/(api|Cube|Auth|Sso|Notify|Admin|Mfa|Ai)(\/|$)/i.test(path)) return route.continue();

    // 页面路由（/Admin/User 之类）交给 Vite 的 SPA 回退；只有 /api 前缀才是接口
    if (/^\/Admin\//i.test(path) && !/^\/api\//i.test(path) && request.resourceType() === 'document') return route.continue();

    const resolved = await resolveTenant(request);
    const tenantId = resolved.tenantId;
    if (/^\/Auth\/(Info|Tenants)$/i.test(path)) state.resolved.push({ path, ...resolved });

    if (/^\/Auth\/LoginConfig$/i.test(path)) return json(route, { code: 0, data: {} });
    if (/^\/Cube\/Site$/i.test(path)) return json(route, { code: 0, data: { name: '租户 Mock', features: { menuSearch: false } } });
    if (/^\/Cube\/MenuTree$/i.test(path)) return json(route, { code: 0, data: [] });
    if (/^\/Notify\/Count$/i.test(path)) return json(route, { code: 0, data: { count: 0 } });
    if (/^\/Notify\/Recent$/i.test(path)) return json(route, { code: 0, data: [] });
    if (/^\/Notify\/StreamTicket$/i.test(path)) return json(route, { code: 500, message: 'disabled' });

    if (/^\/Auth\/Info$/i.test(path)) {
      const current = tenantById(tenantId);
      return json(route, {
        code: 0,
        data: {
          id: 1,
          name: 'alice',
          displayName: 'Alice',
          isSystemAdmin: state.isSystemAdmin,
          permission: '',
          enableTenant: state.enableTenant,
          tenantId,
          tenantName: current.name,
          tenantCode: current.code,
          // 顶栏切换器只应看到后端 GetSwitchable 的结果
          tenants: state.enableTenant ? tenantItems.filter((item) => (state.infoTenantIds ? state.infoTenantIds.includes(item.tenantId) : canSwitch(item, state))).map((item) => ({ id: item.tenantId, code: item.code, name: item.name })) : [],
        },
      });
    }
    if (/^\/Admin\/User\/Info$/i.test(path) || /^\/api\/Admin\/User\/Info$/i.test(path)) {
      return json(route, { code: 0, data: { id: 1, name: 'alice', displayName: 'Alice', roleName: '管理员', sex: 0, online: true, logins: 3 } });
    }
    if (/^\/Auth\/Tenants$/i.test(path)) {
      state.tenantRequests++;
      if (state.loadMode === 'network') return route.abort('failed');
      if (state.loadMode === 'http500') return json(route, { code: 500, message: '租户列表不可用' }, 500);
      if (state.loadMode === 'html') return route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>gateway</body></html>' });
      if (state.loadMode === 'no-content') return route.fulfill({ status: 204 });
      if (state.loadMode === 'empty-body') return route.fulfill({ status: 200, contentType: 'application/json', body: '' });
      if (state.loadMode === 'json-null') return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
      const valid = {
        enableTenant: true,
        currentTenantId: tenantId,
        isSystemAdmin: state.isSystemAdmin,
        items: tenantItems.map((item) => ({ ...item, isCurrent: item.tenantId === tenantId, canSwitch: canSwitch(item, state) })),
      };
      if (state.loadMode === 'no-items') return json(route, { code: 0, data: { enableTenant: true, currentTenantId: tenantId, isSystemAdmin: false } });
      if (state.loadMode === 'items-null') return json(route, { code: 0, data: { ...valid, items: null } });
      if (state.loadMode === 'bad-item') return json(route, { code: 0, data: { ...valid, items: [...valid.items.slice(0, 2), { name: '缺编号' }] } });
      if (state.loadMode === 'no-enable-flag') return json(route, { code: 0, data: { currentTenantId: tenantId, isSystemAdmin: false, items: [] } });
      if (state.loadMode === 'no-current-tenant-id') return json(route, { code: 0, data: { enableTenant: true, isSystemAdmin: false, items: [] } });
      if (state.loadMode === 'no-system-admin-flag') return json(route, { code: 0, data: { enableTenant: true, currentTenantId: 0, items: [] } });
      if (!state.enableTenant) return json(route, { code: 0, data: { enableTenant: false, currentTenantId: 0, isSystemAdmin: state.isSystemAdmin, items: [] } });
      return json(route, { code: 0, data: valid });
    }
    if (/^\/Auth\/SwitchTenant$/i.test(path)) {
      state.switchCalls.push({ method: request.method(), url: request.url(), postData: request.postData(), headers: await request.allHeaders() });
      state.switchResolved.push({ path, ...resolved });
      if (state.switchGate) await state.switchGate.hold();
      switch (state.switchMode) {
        case 'network':
          return route.abort('failed');
        case 'http401':
          return json(route, { code: 401, message: '登录已过期' }, 401);
        case 'business401':
          return json(route, { code: 401, message: '登录已过期' });
        case 'business-string-401':
          return json(route, { code: '401', message: '登录已过期（字符串码）' });
        case 'http400':
          return json(route, { code: 400, message: '租户已停用，无法切换' }, 400);
        case 'http403':
          return json(route, { code: 403, message: '无权切换到该租户' }, 403);
        case 'http500':
          return json(route, { code: 500, message: '服务器繁忙，请稍后再试' }, 500);
        case 'business':
          return json(route, { code: 500, message: '无法切换到该租户' });
        case 'html':
          return route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>gateway</body></html>' });
        case 'no-content':
          return route.fulfill({ status: 204 });
        case 'empty-body':
          return route.fulfill({ status: 200, contentType: 'application/json', body: '' });
        case 'json-null':
          return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
        case 'data-false':
          return json(route, { code: 0, data: false, message: 'ok' });
        case 'no-data':
          return json(route, { code: 0, message: 'ok' });
        case 'data-string':
          return json(route, { code: 0, data: 'true', message: 'ok' });
        default: {
          // 服务端按真实写 Cookie 的优先级处理：目标租户取自查询参数 tenantId
          const target = Number(url.searchParams.get('tenantId'));
          return json(route, { code: 0, data: true, message: 'ok' }, 200, { 'set-cookie': `${TENANT_COOKIE}=${target}; Path=/; HttpOnly; SameSite=Lax` });
        }
      }
    }
    state.unexpected.push(`${request.method()} ${path}${url.search}`);
    return json(route, { code: 404, message: `unmocked ${path}` }, 404);
  });

  return state;
}

const switchButtons = (page: Page) => page.getByRole('button', { name: '切换租户' });
const row = (page: Page, name: string) => page.getByRole('row', { name: new RegExp(name) });
const currentTenant = (page: Page) => page.locator('.current-tenant').first();

test.describe('SPA-12 我的租户页', () => {
  test('13 条成员关系全部可见，含当前租户、角色、状态、加入时间与停用原因', async ({ page }) => {
    const state = await setup(page);
    await page.goto('/account/tenants');

    await expect(currentTenant(page)).toHaveText('租户01');
    await expect(page.locator('.tenant-table tbody tr')).toHaveCount(13);
    await expect(row(page, '租户13')).toBeVisible();

    const current = row(page, '租户01');
    await expect(current).toContainText('当前租户');
    await expect(current).toContainText('t1');
    await expect(current).toContainText('管理员');
    await expect(current).toContainText('2026-01-01 00:00:00');
    await expect(current.getByRole('button', { name: '切换租户' })).toHaveCount(0);

    // 非管理员：成员停用不可切换并说明原因；租户停用不可切换并说明原因
    await expect(row(page, '租户03')).toContainText('成员已停用');
    await expect(row(page, '租户03')).toContainText('你在该租户的成员关系已被停用');
    await expect(row(page, '租户03')).toContainText('不可切换');
    await expect(row(page, '租户04')).toContainText('租户已停用');
    await expect(row(page, '租户04')).toContainText('租户已被停用，无法进入该租户');
    await expect(row(page, '租户04')).toContainText('不可切换');
    // 13 条减当前租户、成员停用与租户停用，恰有 10 个可切换按钮
    await expect(switchButtons(page)).toHaveCount(10);
    await expect(page.getByRole('button', { name: '返回管理后台' })).toHaveCount(0);
    expect(state.unexpected).toEqual([]);
  });

  test('切换到非零租户：POST 查询参数、空请求体、旧租户头已清空，刷新后由 Cookie 决定租户', async ({ page }) => {
    const state = await setup(page);
    await page.goto('/account/tenants');
    await expect(currentTenant(page)).toHaveText('租户01');
    // 首次加载的接口确实带着旧 X-Tenant 头
    expect(state.resolved.find((item) => item.path === '/Auth/Tenants')?.headerTenant).toBe('t1');
    await page.evaluate(() => ((window as unknown as { __marker: string }).__marker = 'before-reload'));

    await row(page, '租户05').getByRole('button', { name: '切换租户' }).click();
    await expect.poll(() => state.switchCalls.length).toBe(1);

    const call = state.switchCalls[0];
    expect(call.method).toBe('POST');
    expect(new URL(call.url).searchParams.get('tenantId')).toBe('5');
    expect(call.postData).toBeNull();
    expect(call.headers['x-tenant'] ?? '').toBe('');
    expect(call.headers['x-tenant-id'] ?? '').toBe('');
    // 按真实优先级解析切换请求自身的租户：旧头已清空，由查询参数 tenantId 决定（旧头存在时会解析成 t1）
    expect(state.switchResolved[0]).toMatchObject({ source: 'query', tenantId: 5, headerTenant: '', headerTenantId: '', queryTenantId: '5' });

    // 整页刷新后当前租户由服务端 HttpOnly Cookie 决定，且本地旧租户编码已清除
    await expect(currentTenant(page)).toHaveText('租户05');
    expect(await page.evaluate(() => (window as unknown as { __marker?: string }).__marker)).toBeUndefined();
    expect(await page.evaluate(() => localStorage.getItem('cube.vuetify.tenant'))).toBeNull();
    const info = state.resolved.filter((item) => item.path === '/Auth/Info').at(-1)!;
    expect(info).toMatchObject({ headerTenant: '', headerTenantId: '', cookieTenant: '5', tenantId: 5 });
    expect(state.switchCalls).toHaveLength(1);
    expect(state.unexpected).toEqual([]);
  });

  test('系统管理员从非成员租户返回管理后台：tenantId=0 原样下发', async ({ page }) => {
    const state = await setup(page, { isSystemAdmin: true, initialTenantId: 99, oldTenantCode: 'ext' });
    await page.goto('/account/tenants');

    // /Auth/Tenants 没有本人非成员租户的条目：当前租户名取 /Auth/Info 的 tenantName
    await expect(currentTenant(page)).toHaveText('非成员租户');
    await expect(page.locator('.tenant-table tbody tr')).toHaveCount(13);

    await page.getByRole('button', { name: '返回管理后台' }).click();
    await expect.poll(() => state.switchCalls.length).toBe(1);
    const call = state.switchCalls[0];
    expect(call.method).toBe('POST');
    expect(new URL(call.url).searchParams.get('tenantId')).toBe('0');
    expect(call.postData).toBeNull();
    expect(call.headers['x-tenant'] ?? '').toBe('');
    expect(state.switchResolved[0]).toMatchObject({ source: 'query', tenantId: 0, queryTenantId: '0', headerTenant: '' });

    await expect(currentTenant(page)).toHaveText('管理后台');
    await expect(page.getByRole('button', { name: '返回管理后台' })).toHaveCount(0);
    await expect(page.getByText('当前位于管理后台')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('cube.vuetify.tenant'))).toBeNull();
  });

  test('系统管理员：成员关系停用仍可切换（以后端 canSwitch 为准），租户停用不可切换', async ({ page }) => {
    const state = await setup(page, { isSystemAdmin: true });
    await page.goto('/account/tenants');
    await expect(row(page, '租户03')).toContainText('成员已停用');
    await expect(row(page, '租户04')).toContainText('不可切换');
    await expect(row(page, '租户04').getByRole('button', { name: '切换租户' })).toHaveCount(0);
    // 13 条减当前租户与租户停用，恰有 11 个可切换按钮
    await expect(switchButtons(page)).toHaveCount(11);

    await row(page, '租户03').getByRole('button', { name: '切换租户' }).click();
    await expect.poll(() => state.switchCalls.length).toBe(1);
    expect(new URL(state.switchCalls[0].url).searchParams.get('tenantId')).toBe('3');
    await expect(currentTenant(page)).toHaveText('租户03');
  });

  const switchErrors: Array<{ mode: SwitchMode; message: string }> = [
    { mode: 'http400', message: '租户已停用，无法切换' },
    { mode: 'http403', message: '无权切换到该租户' },
    { mode: 'http500', message: '服务器繁忙，请稍后再试' },
    { mode: 'business', message: '无法切换到该租户' },
    { mode: 'business-string-401', message: '登录已过期（字符串码）' },
    { mode: 'network', message: '网络连接已断开，请检查网络后重试' },
  ];
  for (const item of switchErrors) {
    test(`切换失败（${item.mode}）：页面内显示真实消息且只提示一次，不刷新页面`, async ({ page }) => {
      const state = await setup(page, { switchMode: item.mode });
      await page.goto('/account/tenants');
      await expect(currentTenant(page)).toHaveText('租户01');
      await page.evaluate(() => ((window as unknown as { __marker: string }).__marker = 'same-document'));

      await row(page, '租户05').getByRole('button', { name: '切换租户' }).click();
      await expect(page.getByText(item.message)).toHaveCount(1);
      // 没有叠加全局轻提示（立即断言，不重试），且只发出一次请求
      expect(await page.locator('.app-toast .v-alert').count()).toBe(0);
      expect(state.switchCalls).toHaveLength(1);
      await expect(currentTenant(page)).toHaveText('租户01');
      expect(await page.evaluate(() => (window as unknown as { __marker?: string }).__marker)).toBe('same-document');
      // 失败后按钮恢复可用，可再次尝试
      await expect(row(page, '租户05').getByRole('button', { name: '切换租户' })).toBeEnabled();
      expect(state.unexpected).toEqual([]);
    });
  }

  for (const mode of ['http401', 'business401'] as const) {
    test(`切换遇到 401（${mode}）：保持现有全局行为回登录页，页面不叠加错误`, async ({ page }) => {
      const state = await setup(page, { switchMode: mode });
      await page.goto('/account/tenants');
      await expect(currentTenant(page)).toHaveText('租户01');
      await row(page, '租户05').getByRole('button', { name: '切换租户' }).click();
      await page.waitForURL(/\/login/);
      expect(state.switchCalls).toHaveLength(1);
      await expect(page.getByText('登录已过期')).toHaveCount(0);
    });
  }

  const loadErrors: Array<{ mode: LoadMode; message: string }> = [
    { mode: 'http500', message: '租户列表不可用' },
    { mode: 'network', message: '网络连接已断开，请检查网络后重试' },
  ];
  for (const item of loadErrors) {
    test(`加载失败（${item.mode}）：页面内显示真实消息一次，重试后恢复`, async ({ page }) => {
      const state = await setup(page, { loadMode: item.mode });
      await page.goto('/account/tenants');
      await expect(page.getByText(item.message)).toHaveCount(1);
      await expect(page.getByText('资料加载失败')).toHaveCount(1);
      expect(await page.locator('.app-toast .v-alert').count()).toBe(0);

      state.loadMode = 'ok';
      await page.getByRole('button', { name: '重试' }).click();
      await expect(page.locator('.tenant-table tbody tr')).toHaveCount(13);
      await expect(page.getByText(item.message)).toHaveCount(0);
    });
  }

  test('未开启多租户：友好提示，用户菜单与标签页不出现入口', async ({ page }) => {
    const state = await setup(page, { enableTenant: false });
    await page.goto('/account/tenants');
    await expect(page.getByText('未开启多租户')).toBeVisible();
    await expect(page.locator('.tenant-table')).toHaveCount(0);
    await page.locator('.user-menu-btn').click();
    const userMenu = page.locator('.v-overlay--active .v-list-item');
    await expect(userMenu.filter({ hasText: '个人中心' })).toHaveCount(1);
    await expect(userMenu.filter({ hasText: '我的租户' })).toHaveCount(0);
    await expect(page.locator('.account-nav').getByText('我的租户')).toHaveCount(1); // 当前页自身的标签，非多租户站点不会出现在其他页面
    expect(state.unexpected).toEqual([]);
  });
});

test.describe('SPA-12 个人摘要与入口', () => {
  test('个人资料页摘要：当前租户、成员标签与查看全部入口', async ({ page }) => {
    const state = await setup(page, { isSystemAdmin: false });
    await page.goto('/account/profile');

    const summary = page.locator('.tenant-summary');
    await expect(summary.locator('.current-tenant')).toHaveText('租户01');
    await expect(summary.locator('.v-chip')).toHaveCount(13);
    await expect(summary.locator('.v-chip', { hasText: '租户01' })).toContainText('当前租户');
    await expect(summary.locator('.v-chip', { hasText: '租户03' })).toContainText('已停用');
    await expect(summary.locator('.v-chip', { hasText: '租户04' })).toContainText('已停用');

    await summary.getByRole('button', { name: '查看全部' }).click();
    await expect(page).toHaveURL(/\/account\/tenants$/);
    expect(state.unexpected).toEqual([]);
  });

  test('个人资料页摘要加载失败：摘要区显示真实消息一次，可重试', async ({ page }) => {
    const state = await setup(page, { loadMode: 'http500' });
    await page.goto('/account/profile');
    await expect(page.locator('.tenant-summary').getByText('租户列表不可用')).toHaveCount(1);
    state.loadMode = 'ok';
    await page.locator('.tenant-summary').getByRole('button', { name: '重试' }).click();
    await expect(page.locator('.tenant-summary .v-chip')).toHaveCount(13);
  });

  test('用户菜单进入我的租户；顶栏切换器只列后端可切换租户并走同一安全切换', async ({ page }) => {
    const state = await setup(page, { isSystemAdmin: false });
    await page.goto('/account/profile');
    await page.locator('.user-menu-btn').click();
    await page.locator('.v-overlay--active .v-list-item').filter({ hasText: '我的租户' }).click();
    await expect(page).toHaveURL(/\/account\/tenants$/);

    // 顶栏切换器：13 条中去掉成员停用与租户停用，剩 11 条（含当前租户）
    await page.locator('.tenant-btn').click();
    const menuItems = page.locator('.v-overlay--active .v-list-item');
    await expect(menuItems).toHaveCount(11);
    await expect(menuItems.filter({ hasText: '租户03' })).toHaveCount(0);
    await expect(menuItems.filter({ hasText: '租户04' })).toHaveCount(0);

    await menuItems.filter({ hasText: '租户07' }).click();
    await expect.poll(() => state.switchCalls.length).toBe(1);
    expect(new URL(state.switchCalls[0].url).searchParams.get('tenantId')).toBe('7');
    expect(state.switchCalls[0].postData).toBeNull();
    expect(state.switchCalls[0].headers['x-tenant'] ?? '').toBe('');
    await expect(page.locator('.tenant-btn')).toContainText('租户07');
  });

  test('系统管理员顶栏切换器含管理后台，tenantId=0 原样下发', async ({ page }) => {
    const state = await setup(page, { isSystemAdmin: true });
    await page.goto('/account/profile');
    await page.locator('.tenant-btn').click();
    const menuItems = page.locator('.v-overlay--active .v-list-item');
    // 12 条可切换租户 + 管理后台
    await expect(menuItems).toHaveCount(13);
    await menuItems.filter({ hasText: '管理后台' }).click();
    await expect.poll(() => state.switchCalls.length).toBe(1);
    expect(new URL(state.switchCalls[0].url).searchParams.get('tenantId')).toBe('0');
    await expect(page.locator('.tenant-btn')).toContainText('管理后台');
  });
});

const INVALID_SWITCH = '切换未生效：服务端响应无效，请稍后重试';
const INVALID_LOAD = '租户数据无效，请稍后重试';
const invalidSwitchModes: InvalidSwitchMode[] = ['html', 'no-content', 'empty-body', 'json-null', 'data-false', 'no-data', 'data-string'];
const invalidLoadModes: InvalidLoadMode[] = ['html', 'no-content', 'empty-body', 'json-null', 'no-items', 'items-null', 'bad-item', 'no-enable-flag', 'no-current-tenant-id', 'no-system-admin-flag'];

test.describe('SPA-12 顶栏切换器显示规则', () => {
  const switcher = (page: Page) => page.locator('.tenant-btn');

  test('普通用户 /Auth/Info.tenants 为空或仅当前项：不显示切换器；有其它目标时显示', async ({ page }) => {
    const state = await setup(page, { isSystemAdmin: false });
    state.infoTenantIds = [];
    await page.goto('/account/profile');
    await expect(page.locator('.user-menu-btn')).toBeVisible();
    expect(await switcher(page).count()).toBe(0);

    state.infoTenantIds = [1];
    await page.reload();
    await expect(page.locator('.user-menu-btn')).toBeVisible();
    expect(await switcher(page).count()).toBe(0);

    state.infoTenantIds = [1, 2];
    await page.reload();
    await expect(switcher(page)).toBeVisible();
  });

  test('系统管理员在租户内即使 tenants 只有当前项也保留返回管理后台（tenantId=0）', async ({ page }) => {
    const state = await setup(page, { isSystemAdmin: true });
    state.infoTenantIds = [1];
    await page.goto('/account/profile');
    await switcher(page).click();
    const items = page.locator('.v-overlay--active .v-list-item');
    await expect(items).toHaveCount(2);
    await items.filter({ hasText: '管理后台' }).click();
    await expect.poll(() => state.switchCalls.length).toBe(1);
    expect(new URL(state.switchCalls[0].url).searchParams.get('tenantId')).toBe('0');
  });

  test('系统管理员在管理后台且 tenants 为空：不显示切换器', async ({ page }) => {
    const state = await setup(page, { isSystemAdmin: true, initialTenantId: 0, oldTenantCode: '' });
    state.infoTenantIds = [];
    await page.goto('/account/profile');
    await expect(page.locator('.user-menu-btn')).toBeVisible();
    expect(await switcher(page).count()).toBe(0);
  });
});

test.describe('SPA-12 响应不合约定按失败处理', () => {
  for (const mode of invalidSwitchModes) {
    test(`切换响应无效（${mode}）：不清旧租户编码、不刷新，页内只提示一次`, async ({ page }) => {
      const state = await setup(page, { switchMode: mode });
      await page.goto('/account/tenants');
      await expect(currentTenant(page)).toHaveText('租户01');
      await page.evaluate(() => ((window as unknown as { __marker: string }).__marker = 'same-document'));

      await row(page, '租户05').getByRole('button', { name: '切换租户' }).click();
      await expect(page.getByText(INVALID_SWITCH)).toHaveCount(1);
      expect(await page.locator('.app-toast .v-alert').count()).toBe(0);
      expect(state.switchCalls).toHaveLength(1);
      // 未生效：旧租户编码保留，页面没有刷新，当前租户不变，按钮恢复可用
      expect(await page.evaluate(() => localStorage.getItem('cube.vuetify.tenant'))).toBe('t1');
      expect(await page.evaluate(() => (window as unknown as { __marker?: string }).__marker)).toBe('same-document');
      await expect(currentTenant(page)).toHaveText('租户01');
      await expect(row(page, '租户05').getByRole('button', { name: '切换租户' })).toBeEnabled();
    });
  }

  for (const mode of ['html', 'data-false', 'json-null'] as const) {
    test(`顶栏切换遇到无效响应（${mode}）：只弹一次提示，不清旧编码、不刷新`, async ({ page }) => {
      const state = await setup(page, { switchMode: mode });
      await page.goto('/account/profile');
      await page.evaluate(() => ((window as unknown as { __marker: string }).__marker = 'same-document'));
      await page.locator('.tenant-btn').click();
      await page.locator('.v-overlay--active .v-list-item').filter({ hasText: '租户07' }).click();

      await expect(page.locator('.app-toast .v-alert')).toHaveCount(1);
      await expect(page.locator('.app-toast .v-alert')).toContainText(INVALID_SWITCH);
      expect(state.switchCalls).toHaveLength(1);
      expect(await page.evaluate(() => localStorage.getItem('cube.vuetify.tenant'))).toBe('t1');
      expect(await page.evaluate(() => (window as unknown as { __marker?: string }).__marker)).toBe('same-document');
      // 失败后锁已释放，入口恢复可用
      await page.locator('.tenant-btn').click();
      await expect(page.locator('.v-overlay--active .v-list-item').filter({ hasText: '租户07' })).not.toHaveClass(/v-list-item--disabled/);
    });
  }

  for (const mode of invalidLoadModes) {
    test(`/Auth/Tenants 响应无效（${mode}）：页面显示加载失败，不显示"暂无租户"或"未开启多租户"，重试后恢复`, async ({ page }) => {
      const state = await setup(page, { loadMode: mode });
      await page.goto('/account/tenants');
      await expect(page.getByText(INVALID_LOAD)).toHaveCount(1);
      await expect(page.getByText('资料加载失败')).toHaveCount(1);
      expect(await page.getByText('暂无租户').count()).toBe(0);
      expect(await page.getByText('未开启多租户').count()).toBe(0);
      expect(await page.locator('.tenant-table').count()).toBe(0);
      expect(await page.locator('.app-toast .v-alert').count()).toBe(0);

      state.loadMode = 'ok';
      await page.getByRole('button', { name: '重试' }).click();
      await expect(page.locator('.tenant-table tbody tr')).toHaveCount(13);
    });
  }

  for (const mode of invalidLoadModes) {
    test(`个人资料摘要遇到无效响应（${mode}）：只在摘要卡片内提示一次`, async ({ page }) => {
      const state = await setup(page, { loadMode: mode });
      await page.goto('/account/profile');
      const summary = page.locator('.tenant-summary');
      await expect(summary.getByText(INVALID_LOAD)).toHaveCount(1);
      await expect(page.getByText(INVALID_LOAD)).toHaveCount(1);
      // 资料页其它区域不受影响：没有页头错误条、没有轻提示，也没有"暂无租户"
      expect(await page.locator('.profile-page .v-card-text > .v-alert').count()).toBe(0);
      expect(await page.locator('.app-toast .v-alert').count()).toBe(0);
      expect(await page.getByText('暂无租户').count()).toBe(0);
      expect(await summary.locator('.v-chip').count()).toBe(0);
      await expect(page.getByRole('textbox', { name: '昵称' })).toBeVisible();

      state.loadMode = 'ok';
      await summary.getByRole('button', { name: '重试' }).click();
      await expect(summary.locator('.v-chip')).toHaveCount(13);
    });
  }

  test('未开启多租户的有效响应仍显示友好提示（与响应无效区分）', async ({ page }) => {
    await setup(page, { enableTenant: false });
    await page.goto('/account/tenants');
    await expect(page.getByText('未开启多租户')).toBeVisible();
    expect(await page.getByText(INVALID_LOAD).count()).toBe(0);
  });
});

test.describe('SPA-12 切换互斥', () => {
  test('我的租户页切换进行中：顶栏与页内所有入口禁用，重复调用被拒绝，只发出一次请求', async ({ page }) => {
    const state = await setup(page);
    const gate = createGate();
    state.switchGate = gate;
    await page.goto('/account/tenants');
    await expect(currentTenant(page)).toHaveText('租户01');

    await row(page, '租户05').getByRole('button', { name: '切换租户' }).click();
    await gate.arrived;

    // 页内：其余切换按钮与刷新都禁用
    await expect(row(page, '租户06').getByRole('button', { name: '切换租户' })).toBeDisabled();
    await expect(page.locator('.tenants-page').getByRole('button', { name: '刷新' })).toBeDisabled();
    // 顶栏：所有条目禁用，强行点击也不会发出第二次请求
    await page.locator('.tenant-btn').click();
    const items = page.locator('.v-overlay--active .v-list-item');
    await expect(items.filter({ hasText: '租户07' })).toHaveClass(/v-list-item--disabled/);
    await items.filter({ hasText: '租户07' }).click({ force: true });
    expect(state.switchCalls).toHaveLength(1);

    gate.release();
    await expect(currentTenant(page)).toHaveText('租户05');
    expect(state.switchCalls).toHaveLength(1);
    expect(new URL(state.switchCalls[0].url).searchParams.get('tenantId')).toBe('5');
  });

  test('顶栏切换进行中：我的租户页入口禁用，强行点击不会发出第二次请求', async ({ page }) => {
    const state = await setup(page);
    const gate = createGate();
    state.switchGate = gate;
    await page.goto('/account/tenants');
    await expect(currentTenant(page)).toHaveText('租户01');

    await page.locator('.tenant-btn').click();
    await page.locator('.v-overlay--active .v-list-item').filter({ hasText: '租户07' }).click();
    await gate.arrived;

    await expect(row(page, '租户05').getByRole('button', { name: '切换租户' })).toBeDisabled();
    await row(page, '租户05').getByRole('button', { name: '切换租户' }).click({ force: true });
    await page.locator('.tenant-btn').click();
    await expect(page.locator('.v-overlay--active .v-list-item').filter({ hasText: '租户08' })).toHaveClass(/v-list-item--disabled/);
    await page.locator('.v-overlay--active .v-list-item').filter({ hasText: '租户08' }).click({ force: true });
    expect(state.switchCalls).toHaveLength(1);

    gate.release();
    await expect(page.locator('.tenant-btn')).toContainText('租户07');
    expect(state.switchCalls).toHaveLength(1);
    expect(new URL(state.switchCalls[0].url).searchParams.get('tenantId')).toBe('7');
  });

  test('切换失败后释放锁：两个入口都恢复可用并可再次切换', async ({ page }) => {
    const state = await setup(page, { switchMode: 'http500' });
    const gate = createGate();
    state.switchGate = gate;
    await page.goto('/account/tenants');
    await row(page, '租户05').getByRole('button', { name: '切换租户' }).click();
    await gate.arrived;
    await expect(row(page, '租户06').getByRole('button', { name: '切换租户' })).toBeDisabled();
    gate.release();
    await expect(page.getByText('服务器繁忙，请稍后再试')).toHaveCount(1);
    await expect(row(page, '租户06').getByRole('button', { name: '切换租户' })).toBeEnabled();

    state.switchGate = undefined;
    state.switchMode = 'ok';
    await row(page, '租户06').getByRole('button', { name: '切换租户' }).click();
    await expect(currentTenant(page)).toHaveText('租户06');
    expect(state.switchCalls).toHaveLength(2);
  });
});
