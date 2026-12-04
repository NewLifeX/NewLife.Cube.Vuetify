import { expect, test } from '@playwright/test';
import { clickMenu, collectPageErrors, openMenuGroup } from './helpers';

test.describe('导航与布局交互', () => {
  test('侧边栏菜单可展开并跳转到实体页面', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/home');
    const drawer = page.locator('.v-navigation-drawer.app-sider');
    await expect(drawer.getByText('系统管理', { exact: true })).toBeVisible();

    await clickMenu(page, '系统管理', '用户');
    await page.waitForURL('**/Admin/User');
    await expect(page.locator('.v-data-table')).toBeVisible();
    await expect(page.getByRole('button', { name: '新增', exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('多标签页可打开、切换与关闭', async ({ page }) => {
    await page.goto('/home');
    await clickMenu(page, '系统管理', '用户');
    await page.waitForURL('**/Admin/User');
    await expect(page.locator('.tab-strip')).toBeVisible();

    await clickMenu(page, '系统管理', '部门');
    await page.waitForURL('**/Admin/Department');
    const tabs = page.locator('.tab-strip .v-chip');
    await expect(tabs).toHaveCount(3); // 首页 + 用户 + 部门

    // 关闭当前标签回到上一个
    await tabs.filter({ hasText: '部门' }).locator('.v-chip__close').click();
    await page.waitForURL('**/Admin/User');

    // 关闭全部回到首页
    await page.getByRole('button', { name: '更多', exact: true }).click();
    await page.getByText('关闭全部', { exact: true }).click();
    await page.waitForURL('**/home');
    await expect(page.getByText('用户总数', { exact: true })).toBeVisible();
  });

  test('标签页刷新后保持已打开标签', async ({ page }) => {
    await page.goto('/home');
    await clickMenu(page, '系统管理', '用户');
    await page.waitForURL('**/Admin/User');
    await expect(page.locator('.tab-strip')).toContainText('用户');

    await page.reload();
    await expect(page.locator('.tab-strip')).toContainText('用户');
    await expect(page.locator('.v-data-table')).toBeVisible();
  });

  test('深色模式切换生效并可还原', async ({ page }) => {
    await page.goto('/home');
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

  test('侧边栏折叠与展开', async ({ page }) => {
    await page.goto('/home');
    // 页面右上还有 AI 诊断抽屉，同为 .v-navigation-drawer，这里只取应用侧栏
    const drawer = page.locator('.v-navigation-drawer.app-sider');
    await expect(drawer).toBeVisible();
    await expect(drawer).not.toHaveClass(/v-navigation-drawer--rail/);
    await page.locator('.v-app-bar__nav-icon, .v-app-bar button').first().click();
    await expect(drawer).toHaveClass(/v-navigation-drawer--rail/);
    await page.locator('.v-app-bar__nav-icon, .v-app-bar button').first().click();
    await expect(drawer).not.toHaveClass(/v-navigation-drawer--rail/);
  });

  test('侧栏叶子菜单图标按语义区分', async ({ page }) => {
    await page.goto('/home');
    const drawer = page.locator('.v-navigation-drawer.app-sider');
    await expect(drawer.getByText('系统管理', { exact: true })).toBeVisible();

    // 叶子项：非分组标题的列表项；图标取 prepend 里的 mdi class
    const icons = await drawer.locator('.v-list-item:not(.v-list-group__header)').evaluateAll((items) =>
      items.map((el) => {
        const label = el.querySelector('.v-list-item-title')?.textContent?.trim() || '';
        const cls = el.querySelector('.v-list-item__prepend i.v-icon')?.getAttribute('class') || '';
        const name = /(?:^|\s)(mdi-[a-z0-9-]+)(?:\s|$)/.exec(cls)?.[1] || '';
        return { label, name };
      }),
    );

    expect(icons.length).toBeGreaterThanOrEqual(10);
    const missing = icons.filter((item) => !item.name).map((item) => item.label);
    expect(missing, `缺少图标的菜单：${missing.join('、')}`).toEqual([]);
    const distinct = new Set(icons.map((item) => item.name)).size;
    expect(distinct).toBeGreaterThanOrEqual(Math.ceil(icons.length / 2));
  });

  test('面包屑显示首页与当前页面', async ({ page }) => {
    await page.goto('/Admin/User');
    const breadcrumb = page.locator('.v-breadcrumbs');
    await expect(breadcrumb).toContainText('首页');
    await expect(breadcrumb).toContainText('用户');
  });

  test('Ctrl+K 菜单搜索可过滤并回车跳转', async ({ page }) => {
    await page.goto('/home');
    await page.keyboard.press('Control+k');
    const dialog = page.locator('.v-dialog');
    await expect(dialog.getByPlaceholder('输入菜单名称，回车跳转')).toBeVisible();

    await dialog.getByPlaceholder('输入菜单名称，回车跳转').fill('用户');
    await expect(dialog.getByText('系统管理 › 用户', { exact: true })).toBeVisible();
    await dialog.getByPlaceholder('输入菜单名称，回车跳转').press('Enter');
    await page.waitForURL('**/Admin/User');
  });

  test('语言切换下拉列出跟随系统选项', async ({ page }) => {
    await page.goto('/home');
    await page.locator('.language-switch').click();
    await expect(page.getByText('跟随系统', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
  });
});
