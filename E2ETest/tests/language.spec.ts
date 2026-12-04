import { expect, test } from '@playwright/test';

/** 切换语言会刷新页面以重新拉取后端菜单与元数据 */
async function switchLanguage(page: import('@playwright/test').Page, label: string) {
  await page.locator('.language-switch').click();
  const reload = page.waitForEvent('load', { timeout: 30_000 });
  await page.locator('.v-overlay--active').getByText(label, { exact: true }).click();
  await reload;
}

test.describe('多语言即时切换', () => {
  test('切英文后 html lang、侧栏与列头文案变化，切回中文恢复', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.v-data-table')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    await expect(page.locator('.v-navigation-drawer.app-sider').getByText('系统管理', { exact: true })).toBeVisible();

    await switchLanguage(page, 'English');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
    // 菜单与字段标题由后端按 Accept-Language 下发
    await expect(page.locator('.v-navigation-drawer.app-sider').getByText('System', { exact: true })).toBeVisible();
    await expect(page.locator('.v-navigation-drawer.app-sider').getByText('系统管理', { exact: true })).toHaveCount(0);
    await expect(page.locator('.v-data-table thead th').filter({ hasText: 'Gender' })).toBeVisible();
    await expect(page.locator('.v-data-table thead th').filter({ hasText: '性别' })).toHaveCount(0);
    // 前端界面词表同步切换
    await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeVisible();

    await switchLanguage(page, '简体中文');
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    await expect(page.locator('.v-navigation-drawer.app-sider').getByText('系统管理', { exact: true })).toBeVisible();
    await expect(page.locator('.v-data-table thead th').filter({ hasText: '性别' })).toBeVisible();
  });
});
