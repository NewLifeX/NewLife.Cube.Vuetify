/**
 * SPA-20r / SPA-21s / SPA-30r / SPA-49r 的界面级验证（Vuetify 皮肤，全接口 mock）。
 *
 * 不启动真实后端：/Auth、/Cube、/Notify、/api 全部由 page.route 截获，只断言渲染出来的界面契约：
 * - 外键搜索项不是「最小值/最大值」数字区间，有 mapProvider 时走远程模糊搜索（SPA-20r）；
 * - 未声明列宽区间的列保持原列宽，声明了 minWidth/columnMaxWidth 的列输出区间宽度并在超上限处省略（SPA-21s）；
 * - 列表页挂载时探测 /charts，无数据不出现图表入口（SPA-30r）；
 * - 角色权限页对受限（租户管理员）给出说明并只放开自己拥有的权限位（SPA-49r）。
 */
import { expect, test, type Page } from '@playwright/test';
import { baseOrigin, json } from './mock-helpers';

interface LogEntry {
  method: string;
  path: string;
  search: URLSearchParams;
}

const FIELD_ID = { name: 'Id', displayName: '编号', typeName: 'Int32', primaryKey: true };

/** 用户在线列表：UserId 是外键（mapProvider，无 dataSource），Amount 是无映射的纯数值列 */
const USER_ONLINE_META = {
  entity: { name: 'UserOnline', displayName: '用户在线', primaryKey: 'Id' },
  setting: { enableNavbar: true, enableFooter: false },
  list: [
    FIELD_ID,
    { name: 'UserName', displayName: '用户', typeName: 'String' },
    { name: 'Amount', displayName: '数量', typeName: 'Int32' },
  ],
  search: [
    { name: 'q', displayName: '关键字', typeName: 'String', kind: 'keyword' },
    {
      name: 'UserId',
      displayName: '用户编号',
      typeName: 'Int32',
      mapField: 'UserId',
      mapProvider: { entity: 'User', key: 'Id', display: 'DisplayName' },
    },
    { name: 'Amount', displayName: '数量', typeName: 'Int32' },
  ],
  addForm: [{ name: 'Remark', displayName: '备注', typeName: 'String' }],
  editForm: [{ name: 'Remark', displayName: '备注', typeName: 'String' }],
  detail: [FIELD_ID, { name: 'UserName', displayName: '用户', typeName: 'String' }],
  toolbar: [],
  ui: {},
};

/** 列宽区间：OAuth 配置式的长文本列声明 minWidth/columnMaxWidth，另一列未声明 */
const OAUTH_META = {
  entity: { name: 'OAuthConfig', displayName: 'OAuth 配置', primaryKey: 'Id' },
  setting: { enableNavbar: true, enableFooter: false },
  list: [
    FIELD_ID,
    { name: 'Type', displayName: '授权类型', typeName: 'String', minWidth: 120, columnMaxWidth: 180 },
    { name: 'Name', displayName: '名称', typeName: 'String' },
  ],
  search: [{ name: 'q', displayName: '关键字', typeName: 'String', kind: 'keyword' }],
  addForm: [],
  editForm: [],
  detail: [FIELD_ID],
  toolbar: [],
  ui: {},
};

/** 权限树：受限模式下后端只下发自己拥有的位 */
const PERMISSION_TREE = {
  role: { id: 7, name: '租户管理员' },
  restricted: true,
  tree: [
    {
      id: 1,
      name: 'Admin',
      displayName: '系统管理',
      flags: [],
      granted: 0,
      children: [
        { id: 2, name: 'User', displayName: '用户', flags: [{ value: 1, name: '查看' }, { value: 2, name: '新增' }], granted: 1 },
      ],
    },
  ],
};

interface MockState {
  chartBody: unknown;
  chartStatus: number;
  chartCalls: number;
  log: LogEntry[];
  unexpected: string[];
}

/** 安装全部接口 mock；不同页面只读取各自的 meta */
async function setup(page: Page): Promise<MockState> {
  const state: MockState = { chartBody: [], chartStatus: 200, chartCalls: 0, log: [], unexpected: [] };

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

    state.log.push({ method: request.method(), path, search: url.searchParams });

    if (/^\/Auth\/LoginConfig$/i.test(path)) return json(route, { code: 0, data: {} });
    if (/^\/Cube\/Site$/i.test(path)) return json(route, { code: 0, data: { name: '关联 Mock', features: { menuSearch: false } } });
    if (/^\/Auth\/Info$/i.test(path)) {
      return json(route, {
        code: 0,
        data: { id: 1, name: 'admin', displayName: '管理员', isSystemAdmin: true, permission: '', enableTenant: true, tenantId: 0, tenants: [] },
      });
    }
    if (/^\/Cube\/MenuTree$/i.test(path)) return json(route, { code: 0, data: [] });
    if (/^\/Notify\/Count$/i.test(path)) return json(route, { code: 0, data: { count: 0 } });
    if (/^\/Notify\/Recent$/i.test(path)) return json(route, { code: 0, data: [] });
    if (/^\/Notify\/StreamTicket$/i.test(path)) return json(route, { code: 500, message: 'disabled' });
    if (/^\/Cube\/UserSearch$/i.test(path)) {
      return json(route, { code: 0, data: [{ Id: 3, DisplayName: '张三', Name: 'zhangsan' }] });
    }

    if (/^\/api\/Admin\/Role\/PermissionTree$/i.test(path)) return json(route, { code: 0, data: PERMISSION_TREE });
    if (/^\/api\/Admin\/Role$/i.test(path)) {
      return json(route, { code: 0, data: [{ id: 7, name: '租户管理员' }], page: { totalCount: 1, pageIndex: 1, pageSize: 200 } });
    }

    // 图表探测：按用例设定返回空或数据
    if (/\/charts$/i.test(path)) {
      state.chartCalls += 1;
      return json(route, { code: 0, data: state.chartBody }, state.chartStatus);
    }

    const meta = /^\/api\/Admin\/(UserOnline|OAuthConfig)\/meta$/i.exec(path);
    if (meta) {
      const entity = meta[1].toLowerCase();
      return json(route, { code: 0, data: entity === 'useronline' ? USER_ONLINE_META : OAUTH_META });
    }
    if (/^\/api\/Admin\/UserOnline$/i.test(path)) {
      return json(route, { code: 0, data: [{ Id: 1, UserName: '张三', Amount: 3 }, { Id: 2, UserName: '李四', Amount: 5 }], page: { totalCount: 2, pageIndex: 1, pageSize: 20 } });
    }
    if (/^\/api\/Admin\/OAuthConfig$/i.test(path)) {
      return json(route, {
        code: 0,
        data: [{ Id: 1, Type: 'WeChatEnterpriseApplicationWithLongNameForClamp', Name: '企业微信' }],
        page: { totalCount: 1, pageIndex: 1, pageSize: 20 },
      });
    }

    state.unexpected.push(`${request.method()} ${path}`);
    return json(route, { code: 404, message: 'unexpected' }, 404);
  });
  return state;
}

test.describe('SPA-20r 外键搜索不退化', () => {
  test('有 mapProvider 外键走远程模糊搜索，纯数值列不出现区间输入', async ({ page }) => {
    const state = await setup(page);
    await page.goto('/Admin/UserOnline');

    const search = page.locator('.search-bar');
    await expect(search).toBeVisible();
    // 外键：远程关联控件（带 map-select 锚点），不是数字区间
    await expect(search.locator('[data-map-select="UserId"]')).toHaveCount(1);
    // 纯数值列 Amount：不渲染该搜索项，更没有开始/结束区间输入
    await expect(search.locator('[data-map-select="Amount"]')).toHaveCount(0);
    await expect(search.getByPlaceholder('开始')).toHaveCount(0);
    await expect(search.getByPlaceholder('结束')).toHaveCount(0);

    // 远程搜索命中 /Cube/UserSearch?key=
    await search.locator('[data-map-select="UserId"] input').fill('张');
    const call = await page.waitForRequest((request) => request.url().includes('/Cube/UserSearch'));
    expect(new URL(call.url()).searchParams.get('key')).toBe('张');
    // 候选来自远程检索（用户接口只返回昵称时显示昵称，不伪造姓名）
    await expect(page.getByRole('option', { name: '张三' })).toBeVisible();
    expect(state.unexpected).toEqual([]);
  });
});

test.describe('SPA-21s 列宽区间', () => {
  test('声明区间的列省略并可悬浮全文，未声明的列不截断', async ({ page }) => {
    await setup(page);
    await page.goto('/Admin/OAuthConfig');

    // 先定位含长文本的单元格：列顺序/选择列由页面配置决定，不按下标猜
    const typeCell = page.locator('.data-table tbody tr td').filter({ hasText: 'WeChatEnterpriseApplicationWithLongNameForClamp' });
    await expect(typeCell).toHaveCount(1);
    await expect(typeCell.locator('.cell-truncate')).toHaveCount(1);
    // 上限 180px：单元格限制最大宽度，凭悬浮标题看全文
    await expect(typeCell.locator('.cell-truncate')).toHaveCSS('text-overflow', 'ellipsis');
    await expect(typeCell.locator('.cell-truncate')).toHaveAttribute('title', 'WeChatEnterpriseApplicationWithLongNameForClamp');

    // 未声明的列：不启用截断
    const nameCell = page.locator('.data-table tbody tr td').filter({ hasText: '企业微信' });
    await expect(nameCell.locator('.cell-truncate')).toHaveCount(0);
  });
});

test.describe('SPA-30r 图表入口', () => {
  test('charts 为空时不显示图表按钮，有数据时才出现', async ({ page }) => {
    const state = await setup(page);
    await page.goto('/Admin/UserOnline');
    await expect(page.locator('.data-table tbody tr').first()).toBeVisible();
    await expect.poll(() => state.chartCalls).toBeGreaterThan(0);
    await expect(page.getByRole('button', { name: '图表' })).toHaveCount(0);

    // 切到有图表的页面（同一套 mock，只改返回体）
    state.chartBody = [{ title: { text: '分布' }, series: [{ type: 'bar', data: [1, 2] }] }];
    await page.goto('/Admin/OAuthConfig');
    await expect(page.locator('.data-table tbody tr').first()).toBeVisible();
    await expect(page.getByRole('button', { name: '图表' })).toHaveCount(1);
  });

  test('地图就绪后 bar/pie/map 三张图同时存在，非地图图不被清空', async ({ page }) => {
    const state = await setup(page);
    // 与实测 /api/Cube/Area/charts 同形：bar + pie + map(+scatter)
    state.chartBody = [
      {
        title: { text: '按类型' },
        xAxis: { type: 'category', data: ['公司', '部门'] },
        yAxis: { type: 'value' },
        series: [{ type: 'bar', data: [1, 2] }],
      },
      { title: { text: '占比' }, series: [{ type: 'pie', radius: ['40%', '70%'], data: [{ name: 'a', value: 1 }] }] },
      {
        title: { text: '地图' },
        visualMap: { min: 0, max: 3, left: '5%', bottom: '5%', inRange: { color: ['#e0f3f8', '#08519c'] } },
        series: [
          { type: 'map', map: 'china', data: [{ name: '广东省', value: 2 }] },
          { type: 'scatter', coordinateSystem: 'geo', data: [{ name: '广州', value: [113.26, 23.13] }] },
        ],
      },
    ];
    await page.goto('/Admin/OAuthConfig');
    await expect(page.locator('.data-table tbody tr').first()).toBeVisible();
    await page.getByRole('button', { name: '图表' }).click();

    // 三个容器各有一张 ECharts 画布（地图 GeoJSON 是异步加载的，等它画出来）
    await expect(page.locator('.chart-item canvas')).toHaveCount(3, { timeout: 20_000 });
    // 每个容器都真的绘制了（非零尺寸），而不是"实例被清空后留白"
    for (let index = 0; index < 3; index += 1) {
      const box = await page.locator('.chart-item').nth(index).boundingBox();
      expect(box?.width ?? 0).toBeGreaterThan(0);
      expect(box?.height ?? 0).toBeGreaterThan(0);
    }
    expect(state.unexpected).toEqual([]);
  });
});

test.describe('SPA-49r 权限整菜单操作', () => {
  test('受限模式给出说明，非自身权限位不可改，整菜单只读/清空可用', async ({ page }) => {
    await setup(page);
    await page.goto('/admin/role-permission');

    await expect(page.getByText('受限模式：你只能修改自己拥有的权限位').first()).toBeVisible();
    const bulk = page.locator('.perm-bulk');
    await expect(bulk.getByRole('button', { name: '全部权限' })).toBeEnabled();
    await expect(bulk.getByRole('button', { name: '只读权限' })).toBeEnabled();
    await expect(bulk.getByRole('button', { name: '清空权限' })).toBeEnabled();

    // 受限时后端只返回自己拥有的位，勾选框保持可编辑；说明文字与批量操作同时存在
    await expect(page.locator('.perm-flag')).toHaveCount(2);
  });
});
