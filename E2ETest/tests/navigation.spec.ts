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

  test('刷新恢复的旧页签标题按当前菜单纠正', async ({ page }) => {
    await page.goto('/home');
    await clickMenu(page, '系统管理', '用户');
    await page.waitForURL('**/Admin/User');
    await expect(page.locator('.tab-strip [role="tab"]').filter({ hasText: '用户' })).toHaveCount(1);

    await page.evaluate(() => {
      const raw = sessionStorage.getItem('cube.vuetify.tabs') || '[]';
      const tabs = JSON.parse(raw) as Array<{ title: string; path: string }>;
      for (const tab of tabs) if (tab.path === '/Admin/User') tab.title = '旧语言标题';
      sessionStorage.setItem('cube.vuetify.tabs', JSON.stringify(tabs));
    });
    await page.reload();

    const tabs = page.locator('.tab-strip [role="tab"]');
    await expect(tabs.filter({ hasText: '用户' })).toHaveCount(1);
    await expect(tabs.filter({ hasText: '旧语言标题' })).toHaveCount(0);
    await expect(page.locator('.v-data-table')).toBeVisible();
  });

  test('侧栏历史根路径前缀菜单仍跳转到站内页面', async ({ page }) => {
    await page.route('**/Cube/MenuTree*', async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      const rewrite = (items: Array<Record<string, any>>) => {
        for (const item of items) {
          if (item.url === '/Admin/User') item.url = '/~/Admin/User';
          if (Array.isArray(item.children)) rewrite(item.children);
        }
      };
      rewrite(body.data ?? []);
      await route.fulfill({ response, json: body });
    });

    await page.goto('/home');
    await clickMenu(page, '系统管理', '用户');
    await page.waitForURL('**/Admin/User');
    await expect(page.locator('.v-data-table')).toBeVisible();
  });

  test('标签右键菜单按目标显示可用动作并保护固定首页', async ({ page }) => {
    await page.goto('/home');
    await clickMenu(page, '系统管理', '用户');
    await page.waitForURL('**/Admin/User');
    const tabs = page.locator('.tab-strip [role="tab"]');
    await expect(tabs).toHaveCount(2);

    await tabs.filter({ hasText: '首页' }).click({ button: 'right' });
    const menu = page.locator('.v-overlay--active .tab-context-list');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: '刷新当前', exact: true })).toBeEnabled();
    await expect(menu.getByRole('menuitem', { name: '关闭当前', exact: true })).toBeDisabled();
    await expect(menu.getByRole('menuitem', { name: '关闭其它', exact: true })).toBeEnabled();
    await expect(menu.getByRole('menuitem', { name: '关闭全部', exact: true })).toBeEnabled();
    await page.keyboard.press('Escape');
    await expect(page.locator('.v-overlay--active .tab-context-list')).toHaveCount(0);

    // 仅剩首页时关闭类动作全部置灰
    await tabs.filter({ hasText: '用户' }).locator('.v-chip__close').click();
    await page.waitForURL('**/home');
    await expect(tabs).toHaveCount(1);
    await tabs.first().click({ button: 'right' });
    await expect(menu.getByRole('menuitem', { name: '关闭当前', exact: true })).toBeDisabled();
    await expect(menu.getByRole('menuitem', { name: '关闭其它', exact: true })).toBeDisabled();
    await expect(menu.getByRole('menuitem', { name: '关闭全部', exact: true })).toBeDisabled();
  });

  test('非激活标签右键关闭其他并切换，关闭当前不移除激活页', async ({ page }) => {
    await page.goto('/home');
    await clickMenu(page, '系统管理', '用户');
    await page.waitForURL('**/Admin/User');
    await clickMenu(page, '系统管理', '部门');
    await page.waitForURL('**/Admin/Department');

    const tabs = page.locator('.tab-strip [role="tab"]');
    const menu = page.locator('.v-overlay--active .tab-context-list');
    await tabs.filter({ hasText: '用户' }).click();
    await page.waitForURL('**/Admin/User');

    // 右键目标是非激活的「部门」：关闭其他会保留首页与部门，并切到部门
    await tabs.filter({ hasText: '部门' }).click({ button: 'right' });
    await menu.getByRole('menuitem', { name: '关闭其它', exact: true }).click();
    await page.waitForURL('**/Admin/Department');
    await expect(tabs).toHaveCount(2);
    await expect(tabs.filter({ hasText: '部门' })).toHaveAttribute('aria-selected', 'true');
    await expect(tabs.filter({ hasText: '用户' })).toHaveCount(0);

    // 重新打开用户页，再关闭非激活的首页应被菜单禁用（首页固定）
    await clickMenu(page, '系统管理', '用户');
    await page.waitForURL('**/Admin/User');
    await tabs.filter({ hasText: '部门' }).click({ button: 'right' });
    await menu.getByRole('menuitem', { name: '关闭当前', exact: true }).click();
    await expect(tabs).toHaveCount(2); // 首页 + 用户；部门已关闭
    await expect(page).toHaveURL(/\/Admin\/User$/);
    await expect(tabs.filter({ hasText: '用户' })).toHaveAttribute('aria-selected', 'true');
  });

  test('页签右键刷新局部重建当前页并重拉数据，不整页刷新', async ({ page }) => {
    await page.goto('/home');
    await clickMenu(page, '系统管理', '用户');
    await page.waitForURL('**/Admin/User');
    await expect(page.locator('.v-data-table')).toBeVisible();
    await page.evaluate(() => ((window as unknown as { __tabRefreshMarker?: string }).__tabRefreshMarker = 'kept'));

    const refreshed = page.waitForResponse(
      (res) => res.url().includes('/api/Admin/User') && res.request().method() === 'GET' && !res.url().includes('/export'),
    );
    await page.locator('.tab-strip [role="tab"]').filter({ hasText: '用户' }).click({ button: 'right' });
    await page.locator('.v-overlay--active .tab-context-list').getByRole('menuitem', { name: '刷新当前', exact: true }).click();
    await refreshed;
    await expect(page.locator('.v-data-table')).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __tabRefreshMarker?: string }).__tabRefreshMarker)).toBe('kept');
  });

  test('刷新非激活标签会切换目标页并保留会话，键盘可打开菜单和切换标签', async ({ page }) => {
    await page.goto('/home');
    await clickMenu(page, '系统管理', '用户');
    await page.waitForURL('**/Admin/User');
    await clickMenu(page, '系统管理', '部门');
    await page.waitForURL('**/Admin/Department');
    const tabs = page.locator('.tab-strip [role="tab"]');

    // 键盘在首页标签上按 Shift+F10，可打开菜单；Esc 关闭
    await tabs.filter({ hasText: '首页' }).focus();
    await page.keyboard.press('Shift+F10');
    const menu = page.locator('.v-overlay--active .tab-context-list');
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.v-overlay--active .tab-context-list')).toHaveCount(0);

    // 刷新非激活的用户标签：切换到用户页并重建，首页/部门页签与会话标记保持不变
    await page.evaluate(() => ((window as unknown as { __tabRefreshMarker?: string }).__tabRefreshMarker = 'kept'));
    const target = tabs.filter({ hasText: '用户' });
    const refreshed = page.waitForResponse(
      (res) => res.url().includes('/api/Admin/User') && res.request().method() === 'GET' && !res.url().includes('/export'),
    );
    await target.click({ button: 'right' });
    await menu.getByRole('menuitem', { name: '刷新当前', exact: true }).click();
    await refreshed;
    await page.waitForURL('**/Admin/User');
    await expect(target).toHaveAttribute('aria-selected', 'true');
    await expect(tabs.filter({ hasText: '部门' })).toHaveCount(1);
    expect(await page.evaluate(() => (window as unknown as { __tabRefreshMarker?: string }).__tabRefreshMarker)).toBe('kept');

    // 键盘 Enter 可切换到另一个用户页签
    await tabs.filter({ hasText: '部门' }).focus();
    await page.keyboard.press('Enter');
    await page.waitForURL('**/Admin/Department');
    await expect(tabs.filter({ hasText: '部门' })).toHaveAttribute('aria-selected', 'true');
  });

  test('标签右键菜单靠近视口右下角时仍完整可见', async ({ page }) => {
    await page.goto('/home');
    await clickMenu(page, '系统管理', '用户');
    await page.waitForURL('**/Admin/User');
    const target = page.locator('.tab-strip [role="tab"]').filter({ hasText: '用户' });
    await target.evaluate((el) => {
      el.dispatchEvent(
        new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          clientX: window.innerWidth - 2,
          clientY: window.innerHeight - 2,
        }),
      );
    });
    const menu = page.locator('.v-overlay--active .tab-context-list');
    await expect(menu).toBeVisible();
    const box = await menu.boundingBox();
    const viewport = page.viewportSize();
    expect(box).not.toBeNull();
    expect(viewport).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport!.width);
    expect(box!.y + box!.height).toBeLessThanOrEqual(viewport!.height);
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
