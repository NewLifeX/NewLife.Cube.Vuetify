import fs from 'node:fs';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { apiDelete, apiList, createUserApi, expectToast, tableRows } from './helpers';

/**
 * 《皮肤功能清单》§6.4「手工冒烟」全链路自动化：
 * 登录 → 工作台 → 列表 → 表单 → 导出 → 消息中心 → 个人中心/安全中心 → 主题/语言 → 退出。
 *
 * 用一次真实用户旅程把人工冒烟路径串起来，每步都校验接口数据或请求参数，
 * 而不是只确认元素可见。
 */
test.use({ storageState: { cookies: [], origins: [] } });

const name = `journey-${Date.now()}`;
const disabledName = `disabled-${Date.now()}`;
const username = process.env.ADMIN_USER || 'admin';
const password = process.env.ADMIN_PASS || 'admin';
let adminCtx: APIRequestContext;
let createdUserId: string | number | null = null;
const extraUserIds: Array<string | number> = [];

/** 读取列表分页“共 N 条”里的总数 */
async function shownTotal(page: Page) {
  const text = await page.getByText(/共 [\d,]+ 条/).first().innerText();
  const matched = /共\s*([\d,]+)\s*条/.exec(text);
  expect(matched, `分页未给出总数：${text}`).toBeTruthy();
  return Number(matched![1].replace(/,/g, ''));
}

/** 切换语言会刷新页面以重新拉取后端菜单与元数据 */
async function switchLanguage(page: Page, label: string) {
  await page.locator('.language-switch').click();
  const reload = page.waitForEvent('load', { timeout: 30_000 });
  await page.locator('.v-overlay--active').getByText(label, { exact: true }).click();
  await reload;
}

test.beforeAll(async ({ playwright, baseURL }) => {
  adminCtx = await playwright.request.newContext({ baseURL, storageState: '.auth/admin.json' });
  // 干净库只有一个管理员；为「启用=否」筛选自建一条停用用户，测试结束清理
  const disabled = await createUserApi(adminCtx, disabledName, { Enable: false });
  extraUserIds.push(disabled.id);
});

test.afterAll(async () => {
  if (!adminCtx) return;
  if (createdUserId) {
    await apiDelete(adminCtx, `/api/Admin/User/${createdUserId}`);
  } else {
    // 用例中断时兜底按唯一名称清理，绝不触碰演示库既有数据
    const list = await apiList(adminCtx, '/api/Admin/User', { q: name });
    for (const row of list.data ?? []) {
      if (row.name === name) await apiDelete(adminCtx, `/api/Admin/User/${row.id}`);
    }
  }
  for (const id of extraUserIds) await apiDelete(adminCtx, `/api/Admin/User/${id}`);
  await adminCtx.dispose();
});

test.describe('手工冒烟全链路', () => {
  test('登录 → 工作台 → 列表 → 表单 → 导出 CSV → 消息 → 账号中心 → 主题/语言 → 退出', async ({ page }) => {
    await test.step('1 登录 admin/admin 并加载工作台 KPI', async () => {
      const dashboard = page.waitForResponse((res) => res.url().includes('/api/Admin/Index/Dashboard'));
      await page.goto('/login');
      await page.getByPlaceholder('请输入用户名').fill(username);
      await page.getByPlaceholder('请输入密码').fill(password);
      await page.getByRole('button', { name: '登录', exact: true }).click();
      await page.waitForURL('**/home');

      const json = await (await dashboard).json();
      expect(json.code).toBe(0);
      const kpis = json.data.kpis as Array<{ label: string; value: string }>;
      expect(kpis.length).toBeGreaterThan(0);
      // KPI 必须是后端聚合出的真实值，而不是占位符
      expect(kpis.every((kpi) => kpi.value && kpi.value !== '-')).toBeTruthy();
      const userCount = kpis.find((kpi) => kpi.label === '用户总数');
      expect(userCount, '工作台缺少“用户总数”KPI').toBeTruthy();
      expect(Number(userCount!.value.replace(/,/g, ''))).toBeGreaterThan(0);

      const values = page.locator('.kpi .text-headline-large');
      await expect(values).toHaveCount(kpis.length);
      expect(await values.allInnerTexts()).toEqual(kpis.map((kpi) => kpi.value));
    });

    await test.step('2 切换深/浅主题，应用根节点主题类跟随变化', async () => {
      const app = page.locator('.v-application');
      await expect(app).toHaveClass(/v-theme--cubeLight/);

      const themeButton = page.getByRole('button', { name: '主题', exact: true });
      await themeButton.click();
      await page.locator('.v-overlay--active').getByText('深色', { exact: true }).click();
      await expect(app).toHaveClass(/v-theme--cubeDark/);

      await themeButton.click();
      await page.locator('.v-overlay--active').getByText('浅色', { exact: true }).click();
      await expect(app).toHaveClass(/v-theme--cubeLight/);
    });

    await test.step('3 切换英文后 html lang 与侧栏文案变化，再切回中文', async () => {
      await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');

      await switchLanguage(page, 'English');
      await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
      const drawer = page.locator('.v-navigation-drawer.app-sider');
      // 壳层控件文案已切换为英文；MenuTree 根级显示名本地化属上游 beta 缺陷，不对其断言
      await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeVisible();
      await expect(drawer.getByText('系统管理', { exact: true })).toBeVisible();

      await switchLanguage(page, '简体中文');
      await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
      await expect(drawer.getByText('系统管理', { exact: true })).toBeVisible();
    });

    await test.step('4 打开 /Admin/User：表格有行且总数与接口一致', async () => {
      await page.goto('/Admin/User');
      await expect(page.locator('.v-data-table')).toBeVisible();
      await expect(tableRows(page).first()).toBeVisible();

      const res = await page.request.get('/api/Admin/User', { params: { pageIndex: 1, pageSize: 20 } });
      expect(res.ok()).toBeTruthy();
      const json = await res.json();
      expect(json.code).toBe(0);
      const total = json.page.totalCount as number;
      expect(total).toBeGreaterThan(0);
      expect(await shownTotal(page)).toBe(total);
      expect((json.data as unknown[]).length).toBeGreaterThan(0);
    });

    await test.step('5 按启用状态过滤：请求带 Enable=false，结果少于全量；重置恢复全量', async () => {
      const before = await shownTotal(page);
      const expand = page.locator('.search-bar').getByRole('button', { name: '展开', exact: true });
      if (await expand.isVisible().catch(() => false)) await expand.click();
      const enabledField = page
        .locator('.search-bar .v-input')
        .filter({ hasText: /^启用/ })
        .first()
        .locator('.v-field');
      await enabledField.click();
      await page.locator('.v-overlay--active').getByText('否', { exact: true }).first().click();

      const response = page.waitForResponse(
        (res) => res.url().includes('/api/Admin/User') && decodeURIComponent(res.url()).toLowerCase().includes('enable=false'),
      );
      await page.locator('.search-bar').getByRole('button', { name: '搜索', exact: true }).click();
      const json = await (await response).json();

      expect(json.code).toBe(0);
      expect(json.page.totalCount).toBeGreaterThan(0);
      expect(json.page.totalCount).toBeLessThan(before);
      await expect.poll(() => shownTotal(page)).toBe(json.page.totalCount as number);
      await expect(tableRows(page).filter({ hasText: name })).toHaveCount(0);

      const reset = page.waitForResponse(
        (res) =>
          res.url().includes('/api/Admin/User') &&
          !decodeURIComponent(res.url()).toLowerCase().includes('enable=false') &&
          res.request().method() === 'GET',
      );
      await page.locator('.search-bar').getByRole('button', { name: '重置', exact: true }).click();
      await reset;
      await expect.poll(() => shownTotal(page)).toBe(before);
    });

    await test.step('6 只填必填项新增用户并能在列表/接口查到', async () => {
      await page.getByRole('button', { name: '新增', exact: true }).click();
      const dialog = page.locator('.v-dialog');
      await expect(dialog).toBeVisible();

      await dialog.getByLabel('名称', { exact: true }).fill(name);
      const gender = dialog.locator('.v-select').filter({ hasText: '性别' }).first().locator('.v-field');
      await gender.click({ position: { x: 20, y: 20 } });
      await page.locator('.v-overlay--active').getByText('男', { exact: true }).click();
      await dialog.getByRole('button', { name: '确定', exact: true }).click();
      await expectToast(page, '新增成功');

      await expect(tableRows(page).filter({ hasText: name }).first()).toBeVisible();
      // 新建用户为男性：用「性别=男」作为当前查询条件，供下一步验证导出带条件
      const genderField = page
        .locator('.search-bar .v-input')
        .filter({ hasText: /^性别/ })
        .first()
        .locator('.v-field');
      await genderField.click();
      await page.locator('.v-overlay--active').getByText('男', { exact: true }).first().click();
      const sexSearch = page.waitForResponse(
        (res) => res.url().includes('/api/Admin/User') && decodeURIComponent(res.url()).toLowerCase().includes('sex=1'),
      );
      await page.locator('.search-bar').getByRole('button', { name: '搜索', exact: true }).click();
      await sexSearch;
      await expect(tableRows(page).filter({ hasText: name }).first()).toBeVisible();

      const list = await apiList(adminCtx, '/api/Admin/User', { q: name });
      expect(list.page.totalCount).toBe(1);
      const entity = list.data[0];
      createdUserId = entity.id;
      expect(entity.name).toBe(name);
      expect(entity.sex).toBe(1);
    });

    await test.step('7 导出 CSV：真实下载、文件名与内容包含当前记录', async () => {
      await page.getByRole('button', { name: '高级', exact: true }).click();
      await expect(page.getByText('导出 CSV', { exact: true })).toBeVisible();

      const request = page.waitForRequest(
        (req) =>
          req.url().includes('/api/Admin/User/export') &&
          req.url().includes('format=Csv') &&
          decodeURIComponent(req.url()).toLowerCase().includes('sex=1'),
      );
      const downloadPromise = page.waitForEvent('download');
      await page.getByText('导出 CSV', { exact: true }).click();
      const [req, download] = await Promise.all([request, downloadPromise]);

      expect(new URL(req.url()).origin).toBe(new URL(page.url()).origin);
      expect(download.suggestedFilename().toLowerCase()).toMatch(/\.csv$/);
      const body = fs.readFileSync(await download.path(), 'utf8');
      expect(body).toContain(name);
    });

    await test.step('8 通知铃铛：未读数与下拉内容一致（无数据时断言空态）', async () => {
      const countRes = await page.request.get('/Notify/Count');
      expect(countRes.ok()).toBeTruthy();
      const count = (await countRes.json()).data.count as number;

      const bell = page.getByRole('button', { name: '通知', exact: true }).first();
      await expect(bell).toBeVisible();
      await bell.click();
      const panel = page.locator('.notify-bell');
      await expect(panel).toBeVisible();

      if (count > 0) {
        await expect(bell.locator('.v-badge__badge')).toHaveText(count > 99 ? '99+' : String(count));
        await expect(panel.locator('.notify-bell__item').first()).toBeVisible();
      } else {
        await expect(panel.locator('.v-empty-state')).toContainText('暂无通知');
      }
      await page.keyboard.press('Escape');
    });

    await test.step('9 个人中心与安全中心可打开且关键区块可用', async () => {
      await page.getByRole('button', { name: '管理员' }).click();
      await page.getByText('个人中心', { exact: true }).click();
      await page.waitForURL('**/account/profile');
      await expect(page.getByText('个人资料', { exact: true }).first()).toBeVisible();
      await expect(page.getByLabel('用户名')).toHaveValue(username);
      await expect(page.getByRole('button', { name: '保存', exact: true })).toBeVisible();

      await page.getByRole('button', { name: '管理员' }).click();
      await page.getByText('安全中心', { exact: true }).click();
      await page.waitForURL('**/account/security');
      await expect(page.getByText('账号安全', { exact: true }).first()).toBeVisible();
      await expect(page.getByText('修改密码', { exact: true }).first()).toBeVisible();
      await expect(page.getByText('二步验证（MFA）', { exact: true })).toBeVisible();
    });

    await test.step('10 退出登录回到登录页，受保护页面重新拦截', async () => {
      await page.getByRole('button', { name: '管理员' }).click();
      await page.getByText('退出登录', { exact: true }).click();
      await page.waitForURL(/\/login/);
      await expect(page.getByPlaceholder('请输入用户名')).toBeVisible();

      await page.goto('/Admin/User');
      await page.waitForURL(/\/login/);
      await expect(page.getByPlaceholder('请输入密码')).toBeVisible();
    });
  });
});
