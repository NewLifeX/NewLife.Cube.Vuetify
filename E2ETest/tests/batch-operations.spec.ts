import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { apiDelete, apiRows, createParameterApi, unique6 } from './helpers';

let ctx: APIRequestContext;
const created: string[] = [];

test.beforeAll(async ({ playwright, baseURL }) => {
  ctx = await playwright.request.newContext({ baseURL, storageState: '.auth/admin.json' });
});

test.afterAll(async () => {
  for (const path of created.reverse()) await apiDelete(ctx, path);
  await ctx.dispose();
});

async function searchParameter(page: Page, keyword: string) {
  await page.goto('/Admin/Parameter');
  await expect(page.locator('.v-data-table')).toBeVisible();
  await page.locator('.search-bar').getByPlaceholder('请输入关键字').fill(keyword);
  const wait = page.waitForResponse(
    (res) => res.url().includes('/api/Admin/Parameter') && res.url().includes(`q=${keyword}`),
  );
  await page.locator('.search-bar').getByRole('button', { name: '搜索', exact: true }).click();
  await wait;
}

async function selectRows(page: Page, names: string[]) {
  for (const name of names) {
    const row = page.locator('.v-data-table tbody tr', { hasText: name }).first();
    await expect(row).toBeVisible();
    await row.locator('input[type="checkbox"]').check();
  }
}

test.describe('批量操作与删除全部', () => {
  test('批量停用与批量启用作用于选中行', async ({ page }) => {
    const prefix = unique6('batch');
    const rows = await Promise.all([createParameterApi(ctx, `${prefix}-1`), createParameterApi(ctx, `${prefix}-2`)]);
    for (const row of rows) created.push(`/api/Admin/Parameter/${row.id}`);

    await searchParameter(page, prefix);
    await selectRows(page, [`${prefix}-1`, `${prefix}-2`]);
    await expect(page.locator('.batch-bar')).toContainText('已选择 2 项');

    const disableWait = page.waitForResponse(
      (res) => res.url().includes('/api/Admin/Parameter/') && res.request().method() === 'PUT',
    );
    await page.locator('.batch-bar').getByRole('button', { name: '批量停用', exact: true }).click();
    await disableWait;
    await expect
      .poll(async () => {
        const list = await apiRows(ctx, '/api/Admin/Parameter', { q: prefix });
        return list.every((row) => row.enable === false);
      })
      .toBe(true);

    // 数据刷新后选择被清空，重新选中再启用
    await selectRows(page, [`${prefix}-1`, `${prefix}-2`]);
    const enableWait = page.waitForResponse(
      (res) => res.url().includes('/api/Admin/Parameter/') && res.request().method() === 'PUT',
    );
    await page.locator('.batch-bar').getByRole('button', { name: '批量启用', exact: true }).click();
    await enableWait;
    await expect
      .poll(async () => {
        const list = await apiRows(ctx, '/api/Admin/Parameter', { q: prefix });
        return list.every((row) => row.enable === true);
      })
      .toBe(true);
  });

  test('批量删除选中行', async ({ page }) => {
    const prefix = unique6('batchdel');
    const rows = await Promise.all([createParameterApi(ctx, `${prefix}-1`), createParameterApi(ctx, `${prefix}-2`)]);
    // 本用例会删除，失败时由 afterAll 兜底
    for (const row of rows) created.push(`/api/Admin/Parameter/${row.id}`);

    await searchParameter(page, prefix);
    await selectRows(page, [`${prefix}-1`, `${prefix}-2`]);

    const deleteWait = page.waitForResponse(
      (res) => res.url().includes('/api/Admin/Parameter') && res.request().method() === 'DELETE' && res.url().includes('ids='),
    );
    await page.locator('.batch-bar').getByRole('button', { name: '批量删除', exact: true }).click();
    const dialog = page.locator('.v-dialog').filter({ hasText: '确定删除选中的 2 条记录？' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: '删除', exact: true }).click();
    await deleteWait;

    await expect.poll(async () => (await apiRows(ctx, '/api/Admin/Parameter', { q: prefix })).length).toBe(0);
  });

  test('删除全部按当前查询条件删除并展示条件', async ({ page }) => {
    const prefix = unique6('delall');
    const rows = await Promise.all([createParameterApi(ctx, `${prefix}-1`), createParameterApi(ctx, `${prefix}-2`)]);
    for (const row of rows) created.push(`/api/Admin/Parameter/${row.id}`);

    await page.goto('/Admin/Parameter');
    await expect(page.locator('.v-data-table')).toBeVisible();
    // 无条件时按钮禁用，避免误删全表
    await expect(page.getByRole('button', { name: '删除全部', exact: true })).toBeDisabled();

    await page.locator('.search-bar').getByPlaceholder('请输入关键字').fill(prefix);
    await page.locator('.search-bar').getByRole('button', { name: '搜索', exact: true }).click();
    await expect(page.getByRole('button', { name: '删除全部', exact: true })).toBeEnabled();

    await page.getByRole('button', { name: '删除全部', exact: true }).click();
    const dialog = page.locator('.v-dialog').filter({ hasText: '当前查询条件' });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('.condition-pre')).toContainText(prefix);

    const deleteWait = page.waitForResponse(
      (res) => res.url().includes('/api/Admin/Parameter') && res.request().method() === 'DELETE' && res.url().includes(`q=${prefix}`),
    );
    await dialog.getByRole('button', { name: '删除全部', exact: true }).click();
    await deleteWait;
    await expect.poll(async () => (await apiRows(ctx, '/api/Admin/Parameter', { q: prefix })).length).toBe(0);
  });
});
