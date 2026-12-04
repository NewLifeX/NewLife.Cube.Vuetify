import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { apiDelete, apiRows, createParameterApi, createUserApi, unique6 } from './helpers';

let ctx: APIRequestContext;
const created: string[] = [];

test.beforeAll(async ({ playwright, baseURL }) => {
  ctx = await playwright.request.newContext({ baseURL, storageState: '.auth/admin.json' });
});

test.afterAll(async () => {
  for (const path of created.reverse()) await apiDelete(ctx, path);
  await ctx.dispose();
});

/** 按表头文案定位数据行内的单元格 */
async function cellByHeader(page: Page, row: Locator, header: string) {
  const headers = page.locator('.v-data-table thead th');
  const count = await headers.count();
  for (let i = 0; i < count; i++) {
    if ((await headers.nth(i).innerText()).includes(header)) return row.locator('td').nth(i);
  }
  throw new Error(`未找到列：${header}`);
}

async function searchUser(page: Page, keyword: string) {
  await page.goto('/Admin/User');
  await expect(page.locator('.v-data-table')).toBeVisible();
  await page.locator('.search-bar').getByPlaceholder('请输入关键字').fill(keyword);
  const wait = page.waitForResponse((res) => res.url().includes(`q=${keyword}`) && res.url().includes('/api/Admin/User'));
  await page.locator('.search-bar').getByRole('button', { name: '搜索', exact: true }).click();
  await wait;
}

test.describe('列表 ItemType 渲染', () => {
  test('文本/布尔/枚举/关联/图片按元数据渲染', async ({ page }) => {
    const name = unique6('types');
    const item = await createUserApi(ctx, name, { Sex: 1, Enable: true, RoleIds: '3' });
    created.push(`/api/Admin/User/${item.id}`);

    await searchUser(page, name);
    const row = page.locator('.v-data-table tbody tr', { hasText: name }).first();
    await expect(row).toBeVisible();

    // 文本
    await expect(row).toContainText(name);
    // 布尔 Enable
    await expect(await cellByHeader(page, row, '启用')).toHaveText('是');
    // 枚举 Sex（SexKinds 字典）
    await expect(await cellByHeader(page, row, '性别')).toHaveText('男');
    // 关联 mapField（RoleName -> RoleId）
    await expect(await cellByHeader(page, row, '角色')).toContainText('普通用户');
    // 图片（AvatarImage 由后端生成 /Cube/Avatar 地址）
    const avatar = (await cellByHeader(page, row, '头像')).locator('img.cell-image');
    await expect(avatar).toBeVisible();
    await expect(avatar).toHaveAttribute('src', /\/Cube\/Avatar\?id=/);
  });

  test('整数列右对齐并显示千分位', async ({ page }) => {
    const name = unique6('num');
    const item = await createUserApi(ctx, name, { Logins: 1234 });
    created.push(`/api/Admin/User/${item.id}`);

    await searchUser(page, name);
    const row = page.locator('.v-data-table tbody tr', { hasText: name }).first();
    const cell = await cellByHeader(page, row, '登录次数');
    await expect(cell).toHaveText('1,234');

    const wrap = cell.locator('.cell-wrap');
    await expect(wrap).toHaveClass(/cell-num/);
    const justify = await wrap.evaluate((el) => getComputedStyle(el).justifyContent);
    expect(['flex-end', 'flow-end', 'end']).toContain(justify);
  });

  test('日期时间列按 YYYY-MM-DD HH:mm:ss 展示', async ({ page }) => {
    const name = unique6('dt');
    const item = await createParameterApi(ctx, name);
    created.push(`/api/Admin/Parameter/${item.id}`);

    await page.goto('/Admin/Parameter');
    await expect(page.locator('.v-data-table')).toBeVisible();
    await page.locator('.search-bar').getByPlaceholder('请输入关键字').fill(name);
    const wait = page.waitForResponse((res) => res.url().includes(`q=${name}`) && res.url().includes('/api/Admin/Parameter'));
    await page.locator('.search-bar').getByRole('button', { name: '搜索', exact: true }).click();
    await wait;

    const row = page.locator('.v-data-table tbody tr', { hasText: name }).first();
    const cell = await cellByHeader(page, row, '更新时间');
    await expect(cell).toHaveText(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  });

  test('HTML 列按纯文本渲染且超链接列可点击', async ({ page }) => {
    const name = unique6('html');
    const item = await createParameterApi(ctx, name, {
      Remark: '<b>加粗内容</b><i>斜体内容</i>',
    });
    created.push(`/api/Admin/Parameter/${item.id}`);

    // 审计日志异步落库，先等接口能查到再打开页面
    await expect
      .poll(async () => (await apiRows(ctx, '/api/Admin/Log', { q: name })).length, { timeout: 20_000 })
      .toBeGreaterThan(0);

    // 审计日志为 html ItemType，且 TraceId 列是超链接
    await page.goto('/Admin/Log');
    await expect(page.locator('.v-data-table')).toBeVisible();
    await page.locator('.search-bar').getByPlaceholder('请输入关键字').fill(name);
    const wait = page.waitForResponse((res) => res.url().includes(`q=${name}`) && res.url().includes('/api/Admin/Log'));
    await page.locator('.search-bar').getByRole('button', { name: '搜索', exact: true }).click();
    await wait;

    const row = page.locator('.v-data-table tbody tr', { hasText: name }).first();
    await expect(row).toBeVisible();
    const remark = await cellByHeader(page, row, '详细信息');
    // 标签被剥离，只保留正文
    await expect(remark).toContainText('加粗内容');
    await expect(remark).toContainText('斜体内容');
    await expect(remark).not.toContainText('<b>');
    await expect(remark).not.toContainText('<i>');

    const trace = (await cellByHeader(page, row, '性能追踪')).locator('a.cell-link');
    await expect(trace).toBeVisible();
    await expect(trace).toHaveAttribute('href', /star\.newlifex\.com\/trace\?id=/);
  });

  test('软删除标记字段不存在时不显示恢复按钮', async ({ page }) => {
    const rows = await apiRows(ctx, '/api/Admin/Log', { pageSize: 5 });
    expect(rows.length).toBeGreaterThan(0);
    await page.goto('/Admin/Log');
    await expect(page.locator('.v-data-table')).toBeVisible();
    await expect(page.getByRole('button', { name: '恢复', exact: true })).toHaveCount(0);
    // 只读实体不提供新增/删除
    await expect(page.getByRole('button', { name: '新增', exact: true })).toHaveCount(0);
  });
});
