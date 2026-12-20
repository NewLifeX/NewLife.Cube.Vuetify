import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { apiDelete, apiRows, unique6 } from './helpers';

let ctx: APIRequestContext;
const created: string[] = [];

test.beforeAll(async ({ playwright, baseURL }) => {
  ctx = await playwright.request.newContext({ baseURL, storageState: '.auth/admin.json' });
});

test.afterAll(async () => {
  for (const path of created.reverse()) await apiDelete(ctx, path);
  await ctx.dispose();
});

const formats = [
  { key: 'Excel', label: '导出 Excel', ext: '.xlsx' },
  { key: 'Csv', label: '导出 CSV', ext: '.csv' },
  { key: 'Json', label: '导出 JSON', ext: '.json' },
  { key: 'Xml', label: '导出 XML', ext: '.xml' },
  { key: 'Zip', label: '导出 Zip', ext: '.zip' },
];

/** 新版 /meta 无关键字字段：展开搜索区并选择「启用=是」作为当前查询条件 */
async function filterEnabled(page: Page) {
  const expand = page.locator('.search-bar').getByRole('button', { name: '展开', exact: true });
  if (await expand.isVisible().catch(() => false)) await expand.click();
  const field = page
    .locator('.search-bar .v-input')
    .filter({ hasText: /^启用/ })
    .first()
    .locator('.v-field');
  await field.click();
  await page.locator('.v-overlay--active').getByText('是', { exact: true }).first().click();
}

test.describe('导出与导入', () => {
  test('五种格式均可下载且导出携带当前查询条件', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.v-data-table')).toBeVisible();
    // 导入、导出只收在高级菜单中，工具栏不再另摆常驻按钮
    await expect(page.getByRole('button', { name: '导出', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '导入', exact: true })).toHaveCount(0);
    await filterEnabled(page);
    const searchWait = page.waitForResponse(
      (res) => res.url().includes('/api/Admin/User') && decodeURIComponent(res.url()).toLowerCase().includes('enable=true'),
    );
    await page.locator('.search-bar').getByRole('button', { name: '搜索', exact: true }).click();
    await searchWait;

    for (const format of formats) {
      await page.getByRole('button', { name: '高级', exact: true }).click();
      await expect(page.getByText(format.label, { exact: true })).toBeVisible();
      const requestWait = page.waitForRequest(
        (req) =>
          req.url().includes(`format=${format.key}`) &&
          decodeURIComponent(req.url()).toLowerCase().includes('enable=true'),
      );
      const downloadWait = page.waitForEvent('download');
      await page.getByText(format.label, { exact: true }).click();
      const [request, download] = await Promise.all([requestWait, downloadWait]);

      expect(decodeURIComponent(request.url()).toLowerCase()).toContain('enable=true');
      expect(download.suggestedFilename().toLowerCase().endsWith(format.ext)).toBe(true);
      expect(await download.failure()).toBeNull();
    }
  });

  test('导入 CSV 真实落库并可按关键字查询', async ({ page }) => {
    const name = unique6('csv');
    const id = 8_600_000 + (Date.now() % 90_000);
    const csv = `Id,Name,DisplayName,Password,Sex,Enable\n${id},${name},CSV导入,admin123,1,true\n`;

    await page.goto('/Admin/User');
    await expect(page.locator('.v-data-table')).toBeVisible();
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: '高级', exact: true }).click();
    await page.locator('.v-overlay--active .advanced-list').getByText('导入', { exact: true }).click();
    await (await chooser).setFiles({
      name: `${name}.csv`,
      mimeType: 'text/csv',
      buffer: Buffer.from(`\ufeff${csv}`, 'utf8'),
    });

    const dialog = page.locator('.v-dialog').filter({ hasText: '导入结果' });
    await expect(dialog).toBeVisible({ timeout: 20_000 });
    await expect(dialog.getByText('成功', { exact: true })).toBeVisible();

    const rows = await apiRows(ctx, '/api/Admin/User', { q: name });
    const hit = rows.find((row) => row.name === name);
    expect(hit, '导入后应能通过接口查到新用户').toBeTruthy();
    if (hit?.id != null) created.push(`/api/Admin/User/${hit.id}`);
    await dialog.getByText('关闭', { exact: true }).click();
    await expect(dialog).toHaveCount(0);
  });

  test('导入非法文件给出明确错误', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.v-data-table')).toBeVisible();
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: '高级', exact: true }).click();
    await page.locator('.v-overlay--active .advanced-list').getByText('导入', { exact: true }).click();
    await (await chooser).setFiles({
      name: 'not-a-table.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('this is not a table'),
    });

    const dialog = page.locator('.v-dialog').filter({ hasText: '导入结果' });
    await expect(dialog).toBeVisible({ timeout: 20_000 });
    await expect(dialog.locator('.v-alert')).toContainText(/解析失败|导入失败/);
    await dialog.getByText('关闭', { exact: true }).click();
    await expect(dialog).toHaveCount(0);
  });
});
