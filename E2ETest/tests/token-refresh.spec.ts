import { expect, test, type Page } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

const adminUser = process.env.ADMIN_USER || 'admin';
const adminPass = process.env.ADMIN_PASS || 'admin';

async function loginWithRemember(page: Page) {
  await page.goto('/login');
  await page.getByPlaceholder('请输入用户名').fill(adminUser);
  await page.getByPlaceholder('请输入密码').fill(adminPass);
  await page.getByLabel('记住登录状态', { exact: true }).check();
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.waitForURL('**/home');
  await page.locator('.v-navigation-drawer').getByText('系统管理', { exact: true }).first().waitFor();
  return page.evaluate(() => ({
    remember: localStorage.getItem('cube.vuetify.rememberLogin'),
    eligible: localStorage.getItem('cube.vuetify.tokenRefreshEligible'),
    user: localStorage.getItem('cube.vuetify.tokenRefreshUser'),
    refresh: localStorage.getItem('refresh_token'),
  }));
}

function currentRefreshState(page: Page) {
  return page.evaluate(() => ({
    remember: localStorage.getItem('cube.vuetify.rememberLogin'),
    eligible: localStorage.getItem('cube.vuetify.tokenRefreshEligible'),
    user: localStorage.getItem('cube.vuetify.tokenRefreshUser'),
    refresh: localStorage.getItem('refresh_token'),
  }));
}

async function failFirstUserListRequest(page: Page) {
  let blocked = 0;
  await page.route('**/api/Admin/User*', async (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() === 'GET' && url.pathname === '/api/Admin/User' && blocked === 0) {
      blocked += 1;
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ code: 401, message: 'access token expired' }),
      });
      return;
    }
    await route.continue();
  });
  return () => blocked;
}

test.describe('记住登录状态与自动续期', () => {
  test('401 后自动刷新并重放请求，退出时清除刷新凭据', async ({ page }) => {
    const state = await loginWithRemember(page);
    expect(state).toMatchObject({ remember: 'true', eligible: 'true', user: adminUser });
    expect(state.refresh).toBeTruthy();

    const blocked = await failFirstUserListRequest(page);
    const refreshResponse = page.waitForResponse(
      (response) => new URL(response.url()).pathname === '/Auth/Refresh' && response.request().method() === 'POST',
    );

    await page.goto('/Admin/User');
    const response = await refreshResponse;
    expect(response.ok()).toBeTruthy();
    expect((await response.json()).code).toBe(0);
    await expect(page).toHaveURL(/\/Admin\/User$/);
    await expect(page.locator('.v-data-table')).toBeVisible();
    expect(blocked()).toBe(1);

    const afterRefresh = await currentRefreshState(page);
    expect(afterRefresh.eligible).toBe('true');
    expect(afterRefresh.refresh).toBeTruthy();
    expect(afterRefresh.refresh).not.toBe(state.refresh);

    await page.locator('.user-menu-btn').click();
    await page.getByText('退出登录', { exact: true }).click();
    await page.waitForURL('**/login');
    const afterLogout = await currentRefreshState(page);
    expect(afterLogout.eligible).toBeNull();
    expect(afterLogout.refresh).toBeNull();
    expect(afterLogout.user).toBeNull();
  });

  test('刷新失败时退回登录并清除刷新凭据', async ({ page }) => {
    await loginWithRemember(page);
    const blocked = await failFirstUserListRequest(page);
    await page.route('**/Auth/Refresh', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ code: 401, message: 'refresh token expired' }),
      });
    });

    await page.goto('/Admin/User');
    await page.waitForURL((url) => url.pathname === '/login');
    expect(new URL(page.url()).searchParams.get('redirect')).toContain('/Admin/User');
    expect(blocked()).toBe(1);

    const afterFailure = await currentRefreshState(page);
    expect(afterFailure.eligible).toBeNull();
    expect(afterFailure.refresh).toBeNull();
    expect(afterFailure.user).toBeNull();
  });
});
