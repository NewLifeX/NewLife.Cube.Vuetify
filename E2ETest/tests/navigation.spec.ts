import { expect, test } from '@playwright/test';
import { clickMenu, collectPageErrors, openMenuGroup } from './helpers';

test.describe('导航与布局交互', () => {
  test('侧边栏菜单可展开并跳转到实体页面', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/home');
    const drawer = page.locator('.v-navigation-drawer');
    await expect(drawer.getByText('教务系统', { exact: true })).toBeVisible();

    await clickMenu(page, '教务系统', '学生');
    await page.waitForURL('**/School/Student');
    await expect(page.locator('.v-data-table')).toBeVisible();
    await expect(page.getByRole('button', { name: '新增', exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('多标签页可打开、切换与关闭', async ({ page }) => {
    await page.goto('/home');
    await clickMenu(page, '教务系统', '学生');
    await page.waitForURL('**/School/Student');
    await expect(page.locator('.tab-strip')).toBeVisible();

    await clickMenu(page, '教务系统', '班级');
    await page.waitForURL('**/School/Class');
    const tabs = page.locator('.tab-strip .v-chip');
    await expect(tabs).toHaveCount(3); // 首页 + 学生 + 班级

    // 关闭当前标签回到上一个
    await tabs.filter({ hasText: '班级' }).locator('.v-chip__close').click();
    await page.waitForURL('**/School/Student');

    // 关闭全部回到首页
    await page.getByRole('button', { name: '更多', exact: true }).click();
    await page.getByText('关闭全部', { exact: true }).click();
    await page.waitForURL('**/home');
    await expect(page.getByText('用户总数', { exact: true })).toBeVisible();
  });

  test('标签页刷新后保持已打开标签', async ({ page }) => {
    await page.goto('/home');
    await clickMenu(page, '教务系统', '学生');
    await page.waitForURL('**/School/Student');
    await expect(page.locator('.tab-strip')).toContainText('学生');

    await page.reload();
    await expect(page.locator('.tab-strip')).toContainText('学生');
    await expect(page.locator('.v-data-table')).toBeVisible();
  });

  test('深色模式切换生效并可还原', async ({ page }) => {
    await page.goto('/home');
    const app = page.locator('.v-application');
    const darkButton = page.getByTitle('切换到深色主题');
    const lightButton = page.getByTitle('切换到浅色主题');
    if (await darkButton.isVisible().catch(() => false)) {
      await expect(app).toHaveClass(/v-theme--light/);
      await darkButton.click();
      await expect(app).toHaveClass(/v-theme--dark/);
      await lightButton.click();
      await expect(app).toHaveClass(/v-theme--light/);
    } else {
      await expect(app).toHaveClass(/v-theme--dark/);
      await lightButton.click();
      await expect(app).toHaveClass(/v-theme--light/);
    }
  });

  test('侧边栏折叠与展开', async ({ page }) => {
    await page.goto('/home');
    const drawer = page.locator('.v-navigation-drawer');
    await expect(drawer).toBeVisible();
    await expect(drawer).not.toHaveClass(/v-navigation-drawer--rail/);
    await page.locator('.v-app-bar__nav-icon, .v-app-bar button').first().click();
    await expect(drawer).toHaveClass(/v-navigation-drawer--rail/);
    await page.locator('.v-app-bar__nav-icon, .v-app-bar button').first().click();
    await expect(drawer).not.toHaveClass(/v-navigation-drawer--rail/);
  });

  test('面包屑显示首页与当前页面', async ({ page }) => {
    await page.goto('/School/Student');
    const breadcrumb = page.locator('.v-breadcrumbs');
    await expect(breadcrumb).toContainText('首页');
    await expect(breadcrumb).toContainText('学生');
  });

  test('Ctrl+K 菜单搜索可过滤并回车跳转', async ({ page }) => {
    await page.goto('/home');
    await page.keyboard.press('Control+k');
    const dialog = page.locator('.v-dialog');
    await expect(dialog.getByPlaceholder('输入菜单名称，回车跳转')).toBeVisible();

    await dialog.getByPlaceholder('输入菜单名称，回车跳转').fill('班级');
    await expect(dialog.getByText('班级', { exact: true })).toBeVisible();
    await dialog.getByPlaceholder('输入菜单名称，回车跳转').press('Enter');
    await page.waitForURL('**/School/Class');
  });

  test('语言切换下拉列出跟随系统选项', async ({ page }) => {
    await page.goto('/home');
    await page.locator('.language-switch').click();
    await expect(page.getByText('跟随系统', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
  });
});
