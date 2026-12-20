import { expect, test, type APIRequestContext } from '@playwright/test';
import { collectPageErrors } from './helpers';

let ctx: APIRequestContext;

test.beforeAll(async ({ playwright, baseURL }) => {
  ctx = await playwright.request.newContext({ baseURL, storageState: '.auth/admin.json' });
  await ctx.post('/api/Admin/Index/ResetWidgetLayout');
});

test.afterAll(async () => {
  await ctx.post('/api/Admin/Index/ResetWidgetLayout');
  await ctx.dispose();
});

test.describe('首页工作台', () => {
  test('工作台加载 KPI、卡片且无脚本错误', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/home');
    await expect(page.getByText(/(早上好|中午好|下午好|晚上好|夜深了)/)).toBeVisible();
    await expect(page.getByText('用户总数', { exact: true })).toBeVisible();
    await expect(page.getByText('今日登录', { exact: true })).toBeVisible();
    await expect(page.getByText('性能监控', { exact: true })).toBeVisible();
    await expect(page.getByText('系统信息', { exact: true })).toBeVisible();
    await expect(page.getByText('登录与在线', { exact: true })).toBeVisible();
    await expect(page.getByText('个人信息', { exact: true })).toBeVisible();
    await expect(page.getByText('快捷入口', { exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('刷新按钮可重新加载工作台', async ({ page }) => {
    await page.goto('/home');
    await page.getByRole('button', { name: '刷新', exact: true }).click();
    await expect(page.getByText('用户总数', { exact: true })).toBeVisible();
  });

  test('KPI 卡片可跳转到对应页面', async ({ page }) => {
    await page.goto('/home');
    await page.getByText('用户总数', { exact: true }).click();
    await page.waitForURL('**/Admin/User');
    await expect(page.locator('.v-data-table')).toBeVisible();
  });

  test('历史 ~/ 前缀的工作台快捷入口仍跳转到站内路由', async ({ page }) => {
    await page.route('**/api/Admin/Index/Dashboard*', async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      const rewrite = (value: unknown): unknown => {
        if (Array.isArray(value)) return value.map(rewrite);
        if (!value || typeof value !== 'object') return value;
        return Object.fromEntries(
          Object.entries(value as Record<string, unknown>).map(([key, item]) => {
            if (
              (key === 'url' || key === 'href') &&
              typeof item === 'string' &&
              item.startsWith('/') &&
              !item.startsWith('//') &&
              !item.startsWith('/~')
            ) {
              return [key, `/~${item}`];
            }
            return [key, rewrite(item)];
          }),
        );
      };
      await route.fulfill({ response, json: rewrite(body) });
    });

    await page.goto('/home');
    const tile = page.locator('[data-widget="QuickLink"] .quick-tile').first();
    await expect(tile).toBeVisible();
    const href = await tile.getAttribute('href');
    expect(href).toBeTruthy();
    expect(href).not.toContain('~');
    const targetPath = new URL(href!, page.url()).pathname;
    await tile.click();
    await expect(page).toHaveURL((url) => url.pathname === targetPath);
  });

  test('布局编辑：隐藏、保存、恢复与重置', async ({ page }) => {
    await page.goto('/home');

    // 隐藏“个人信息”卡片并保存
    await page.getByRole('button', { name: '编辑布局' }).click();
    const profile = page.locator('[data-widget="Profile"]');
    await expect(profile).toBeVisible();
    await profile.getByRole('button', { name: '隐藏卡片' }).click();
    await expect(page.getByText('已隐藏的卡片')).toBeVisible();
    await page.getByRole('button', { name: '保存', exact: true }).click();
    await expect(page.getByText('布局已保存')).toBeVisible();

    // 刷新后保持隐藏
    await page.reload();
    await expect(page.locator('[data-widget="Profile"]')).toHaveCount(0);
    await expect(page.getByText('用户总数', { exact: true })).toBeVisible();

    // 恢复卡片并保存
    await page.getByRole('button', { name: '编辑布局' }).click();
    await page.getByText('个人信息（点击恢复）').click();
    await page.getByRole('button', { name: '保存', exact: true }).click();
    await expect(page.getByText('布局已保存')).toBeVisible();
    await page.reload();
    await expect(page.locator('[data-widget="Profile"]')).toBeVisible();

    // 重置布局，恢复默认
    await page.getByRole('button', { name: '编辑布局' }).click();
    await page.getByRole('button', { name: '重置', exact: true }).click();
    await expect(page.getByText('布局已重置')).toBeVisible();
    await page.reload();
    await expect(page.locator('[data-widget="Profile"]')).toBeVisible();
  });
});
