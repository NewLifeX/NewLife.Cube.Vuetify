import { expect, test, type Page } from '@playwright/test';
import { apiCreate, apiDelete, collectPageErrors, uniqueName } from './helpers';

const nav = (page: Page) => page.getByTestId('user-nav');
const navItem = (page: Page, key: string) => page.locator(`[data-testid="user-nav"] [data-user-nav-key="${key}"]`);

/** URL 查询参数名大小写不敏感断言（后端/请求层字段名可能是 UserId） */
function hasQuery(url: string, name: string, expected: string): boolean {
  return Array.from(new URL(url).searchParams.entries()).some(
    ([key, value]) => key.toLowerCase() === name.toLowerCase() && value === expected,
  );
}

test.describe('UserNav 用户导航', () => {
  test('本人账户：资料 → 账号安全，激活态与路由正确，无关页不显示', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/account/profile');

    await expect(nav(page)).toHaveAttribute('data-user-nav-kind', 'account');
    await expect(nav(page).locator('.user-nav__title')).toHaveText('管理员');
    await expect(navItem(page, 'profile')).toHaveAttribute('aria-current', 'page');
    await expect(navItem(page, 'security')).toBeVisible();
    // 演示库未开启多租户：「我的租户」不应出现
    await expect(page.locator('[data-user-nav-key="tenants"]')).toHaveCount(0);
    await expect(nav(page).locator('.user-nav__item')).toHaveCount(2);
    // 页面内不再有第二套账号导航
    await expect(page.locator('.account-nav')).toHaveCount(0);

    await navItem(page, 'security').click();
    await expect(page).toHaveURL(/\/account\/security$/);
    await expect(navItem(page, 'security')).toHaveAttribute('aria-current', 'page');
    await expect(navItem(page, 'profile')).not.toHaveAttribute('aria-current', 'page');
    await expect(page.getByText('二步验证（MFA）', { exact: true })).toBeVisible();

    await page.reload();
    await expect(nav(page)).toHaveAttribute('data-user-nav-kind', 'account');
    await expect(navItem(page, 'security')).toHaveAttribute('aria-current', 'page');

    await page.goto('/home');
    await expect(nav(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('本人账户：未开启多租户时直接访问租户页仍保留当前项', async ({ page }) => {
    await page.goto('/account/tenants');
    await expect(nav(page)).toHaveAttribute('data-user-nav-kind', 'account');
    await expect(navItem(page, 'tenants')).toHaveAttribute('aria-current', 'page');
    await expect(navItem(page, 'profile')).toBeVisible();
    await expect(navItem(page, 'security')).toBeVisible();
  });

  test('管理员从用户列表进入目标用户，依次切换六类关联数据并刷新保持', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/Admin/User');
    await expect(page.locator('.v-data-table tbody tr').first()).toBeVisible();
    // 列表页本身不是用户上下文
    await expect(nav(page)).toHaveCount(0);

    const firstDetail = page.locator('.action-user-detail').first();
    await expect(firstDetail).toBeVisible();
    await firstDetail.click();
    await expect(page).toHaveURL(/\/Admin\/User\/Detail\?Id=\d+$/);

    const targetId = new URL(page.url()).searchParams.get('Id')!;
    expect(targetId).toMatch(/^\d+$/);
    await expect(nav(page)).toHaveAttribute('data-user-nav-kind', 'user');
    await expect(nav(page)).toHaveAttribute('data-target-id', targetId);
    await expect(navItem(page, 'basic')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('user-detail-id')).toHaveText(`#${targetId}`);
    await expect(page.getByTestId('user-nav-target-name')).not.toBeEmpty();

    const steps: Array<{ key: string; entity: string; page: RegExp }> = [
      { key: 'binds', entity: 'Admin/UserConnect', page: /\/Admin\/UserConnect\?userId=/ },
      { key: 'tokens', entity: 'Admin/UserToken', page: /\/Admin\/UserToken\?userId=/ },
      { key: 'oauth', entity: 'Admin/OAuthLog', page: /\/Admin\/OAuthLog\?userId=/ },
      { key: 'logs', entity: 'Admin/Log', page: /\/Admin\/Log\?userId=/ },
      { key: 'notices', entity: 'Admin/NotificationRecord', page: /\/Admin\/NotificationRecord\?/ },
    ];

    for (const step of steps) {
      const responsePromise = page.waitForResponse((response) => {
        const url = response.url();
        if (response.request().method() !== 'GET') return false;
        if (!url.includes(`/api/${step.entity}`)) return false;
        if (/\/(meta|charts)(\?|$)/.test(url)) return false;
        return hasQuery(url, 'userId', targetId);
      });
      await navItem(page, step.key).click();
      await expect(page).toHaveURL(step.page);
      const response = await responsePromise;
      expect(response.status(), `${step.entity} HTTP`).toBe(200);
      expect((await response.json()).code, `${step.entity} envelope`).toBe(0);

      await expect(nav(page)).toHaveAttribute('data-user-nav-kind', 'user');
      await expect(nav(page)).toHaveAttribute('data-target-id', targetId);
      await expect(navItem(page, step.key)).toHaveAttribute('aria-current', 'page');
      await expect(navItem(page, step.key)).toHaveCount(1);
      expect(new URL(page.url()).searchParams.get('userId')).toBe(targetId);
      if (step.key === 'notices') expect(new URL(page.url()).searchParams.get('channel')).toBe('InApp');
      await expect(page.locator('.v-data-table, .v-empty-state').first()).toBeVisible();
    }

    // 刷新后仍保持管理员上下文、目标编号与当前激活项
    const reloadList = page.waitForResponse((response) => {
      const url = response.url();
      return response.request().method() === 'GET' && url.includes('/api/Admin/NotificationRecord') && hasQuery(url, 'userId', targetId) && hasQuery(url, 'channel', 'InApp');
    });
    await page.reload();
    await reloadList;
    await expect(nav(page)).toHaveAttribute('data-user-nav-kind', 'user');
    await expect(nav(page)).toHaveAttribute('data-target-id', targetId);
    await expect(navItem(page, 'notices')).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('.v-data-table').first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('目标路径兼容 /Detail/:id 与 Edit；Edit 激活资料详情', async ({ page }) => {
    await page.goto('/Admin/User/Detail/1');
    await expect(nav(page)).toHaveAttribute('data-user-nav-kind', 'user');
    await expect(nav(page)).toHaveAttribute('data-target-id', '1');
    await expect(navItem(page, 'basic')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('user-detail-id')).toHaveText('#1');

    await page.goto('/Admin/User/Edit?Id=1');
    await expect(nav(page)).toHaveAttribute('data-user-nav-kind', 'user');
    await expect(nav(page)).toHaveAttribute('data-target-id', '1');
    await expect(navItem(page, 'basic')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('user-detail-id')).toHaveText('#1');

    // 目标不存在时摘要退回「用户 #编号」，导航链接仍可用
    await page.goto('/Admin/User/Detail?Id=999999');
    await expect(nav(page)).toHaveAttribute('data-user-nav-kind', 'user');
    await expect(nav(page).locator('.user-nav__title')).toHaveText('用户 #999999');
    await expect(navItem(page, 'basic')).toHaveAttribute('aria-current', 'page');
    await expect(navItem(page, 'binds')).toBeVisible();
  });

  test('非管理员通过 ?userId 指向他人：不显示上下文，也不请求目标摘要', async ({ browser, baseURL, request }) => {
    const name = uniqueName('usernav');
    const password = 'e2e-usernav-123';
    const created = await apiCreate(request, '/api/Admin/User', {
      Name: name,
      DisplayName: name,
      Password: password,
      Sex: 1,
      Enable: true,
      RoleIds: '3',
    });
    const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
    try {
      const page = await context.newPage();
      const detailRequests: string[] = [];
      page.on('request', (r) => {
        if (/\/api\/Admin\/User\/\d+(?:\?|$)/.test(r.url())) detailRequests.push(r.url());
      });

      await page.goto('/login');
      await page.getByPlaceholder('请输入用户名').fill(name);
      await page.getByPlaceholder('请输入密码').fill(password);
      await page.getByRole('button', { name: '登录', exact: true }).click();
      await page.waitForURL('**/home', { timeout: 30_000 });

      await page.goto('/Admin/UserConnect?userId=1');
      await page.waitForTimeout(1200);
      await expect(nav(page)).toHaveCount(0);
      expect(detailRequests, '不能为用户导航拉取他人详情').toEqual([]);
      await expect(page.locator('[data-user-nav-key="binds"]')).toHaveCount(0);

      await page.goto('/account/profile');
      await expect(nav(page)).toHaveAttribute('data-user-nav-kind', 'account');
      await expect(navItem(page, 'profile')).toHaveAttribute('aria-current', 'page');
      await expect(nav(page).locator('a[href*="userId="], a[href*="/Admin/User/Detail"]')).toHaveCount(0);
    } finally {
      await context.close();
      await apiDelete(request, `/api/Admin/User/${created.id}`);
    }
  });
});

test.describe('UserNav 手机宽度与键盘', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('管理员上下文：上下文首行 + 导航第二行横向滚动；无页面级溢出；Tab/Enter 可操作', async ({ page }) => {
    await page.goto('/Admin/User/Detail?Id=1');
    await expect(nav(page)).toBeVisible();
    await expect(page.getByTestId('user-nav-target-name')).toHaveText('管理员');

    const pageMetrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(pageMetrics.scrollWidth).toBeLessThanOrEqual(pageMetrics.clientWidth + 1);

    const scroller = page.locator('.user-nav__scroll');
    const scrollMetrics = await scroller.evaluate((el) => ({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }));
    expect(scrollMetrics.scrollWidth).toBeGreaterThan(scrollMetrics.clientWidth + 1);
    await scroller.evaluate((el) => {
      el.scrollLeft = el.scrollWidth;
    });
    await expect.poll(() => scroller.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);

    // 键盘：返回按钮 → Tab 到第一个导航项 → Tab 到第二项 → Enter 切换
    await page.getByTestId('user-nav-back').focus();
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.getAttribute('data-user-nav-key'))).toBe('basic');
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.getAttribute('data-user-nav-key'))).toBe('binds');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/Admin\/UserConnect\?userId=1$/);
    await expect(navItem(page, 'binds')).toHaveAttribute('aria-current', 'page');

    // 刷新仍保持目标上下文
    await page.reload();
    await expect(nav(page)).toHaveAttribute('data-user-nav-kind', 'user');
    await expect(nav(page)).toHaveAttribute('data-target-id', '1');
    await expect(navItem(page, 'binds')).toHaveAttribute('aria-current', 'page');
  });

  test('本人账户 390：不溢出，可在资料与账号安全间切换', async ({ page }) => {
    await page.goto('/account/profile');
    await expect(nav(page)).toHaveAttribute('data-user-nav-kind', 'account');
    const pageMetrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(pageMetrics.scrollWidth).toBeLessThanOrEqual(pageMetrics.clientWidth + 1);

    await navItem(page, 'security').click();
    await expect(page).toHaveURL(/\/account\/security$/);
    await expect(navItem(page, 'security')).toHaveAttribute('aria-current', 'page');
  });
});
