import { expect, test, type APIRequestContext } from '@playwright/test';
import { apiCreate, apiDelete, collectPageErrors, openAddDialog, submitDialog, tableRows, uniqueName } from './helpers';
import { buildZip } from './zip';

let ctx: APIRequestContext;
const created: string[] = [];

test.beforeAll(async ({ playwright, baseURL }) => {
  ctx = await playwright.request.newContext({ baseURL, storageState: '.auth/admin.json' });
});

test.afterAll(async () => {
  for (const path of created.reverse()) await apiDelete(ctx, path);
  await ctx.dispose();
});

test.describe('列表与布局增强功能', () => {
  test('列表展示新增数据并支持关键字搜索', async ({ page }) => {
    const name = uniqueName('用户');
    const item = await apiCreate(ctx, '/api/Admin/User', {
      Name: name,
      DisplayName: name,
      Password: 'e2e12345',
      Sex: 1,
      Enable: true,
    });
    created.push(`/api/Admin/User/${item.id}`);

    await page.goto('/Admin/User');
    await expect(page.getByText(name, { exact: true }).first()).toBeVisible();

    await page.getByPlaceholder('请输入关键字').fill(name);
    await page.getByRole('button', { name: '搜索', exact: true }).click();
    await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
    await page.getByRole('button', { name: '重置', exact: true }).click();
  });

  test('列设置：隐藏列、恢复默认并持久化', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/Admin/User');
    const headers = page.locator('.v-data-table thead th');
    await expect(headers.filter({ hasText: '名称' })).toBeVisible();

    await page.getByRole('button', { name: '列设置' }).click();
    const panel = page.locator('.column-setting');
    await expect(panel).toBeVisible();
    await panel.getByRole('checkbox', { name: '名称' }).uncheck();
    await expect(headers.filter({ hasText: /^名称$/ })).toHaveCount(0);

    // 刷新后保持隐藏
    await page.reload();
    await expect(headers.filter({ hasText: /^名称$/ })).toHaveCount(0);

    await page.getByRole('button', { name: '列设置' }).click();
    await page.locator('.column-setting').getByText('恢复默认', { exact: true }).click();
    await expect(headers.filter({ hasText: /^名称$/ })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('树形表格：菜单实体可展开子节点', async ({ page }) => {
    await page.goto('/Admin/Menu');
    const rows = tableRows(page);
    await expect(rows.first()).toBeVisible();
    const before = await rows.count();
    expect(before).toBeGreaterThan(0);
    // 树形页面数据一次加载完，不显示分页
    await expect(page.locator('.v-pagination')).toHaveCount(0);

    const expander = page.locator('.tree-expand').first();
    await expect(expander).toBeVisible();
    await expander.click();
    await expect.poll(async () => rows.count()).toBeGreaterThan(before);
  });

  test('列表视图可在表格与图表之间切换', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.v-data-table')).toBeVisible();
    await page.getByRole('button', { name: '图表', exact: true }).click();
    await expect(page.getByRole('button', { name: '表格', exact: true })).toBeVisible();
    await page.getByRole('button', { name: '表格', exact: true }).click();
    await expect(page.locator('.v-data-table')).toBeVisible();
  });

  test('列表表头点击按服务端排序重新查询', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.v-data-table')).toBeVisible();
    let sortUrl = '';
    page.on('request', (req) => {
      if (req.url().includes('/api/Admin/User') && req.url().toLowerCase().includes('sort=')) sortUrl = req.url();
    });
    await page.getByRole('columnheader', { name: '名称', exact: true }).click();
    await expect.poll(() => sortUrl, { timeout: 10_000 }).toContain('sort=Name');
  });

  test('高级操作：备份数据弹出确认框并取消', async ({ page }) => {
    await page.goto('/Admin/User');
    await page.getByRole('button', { name: '高级' }).click();
    await page.getByText('备份数据', { exact: true }).click();
    const dialog = page.locator('.v-dialog');
    await expect(dialog).toContainText('确认执行「备份数据」？');
    await dialog.getByRole('button', { name: '取消', exact: true }).click();
    await expect(dialog).toHaveCount(0);
  });

  test('导出：下拉格式触发导出请求', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.v-data-table')).toBeVisible();
    const popupOrDownload = Promise.race([
      page.waitForEvent('popup', { timeout: 10_000 }),
      page.waitForEvent('download', { timeout: 10_000 }),
    ]).catch(() => null);
    await page.getByRole('button', { name: '导出' }).click();
    await expect(page.getByText('导出 Excel', { exact: true })).toBeVisible();
    await page.getByText('导出 Excel', { exact: true }).click();
    const opened = await popupOrDownload;
    expect(opened, '导出应打开新窗口或触发下载').toBeTruthy();
    if (opened && 'suggestedFilename' in opened) {
      // 前端取流后本地下载：检查文件名后缀
      expect(opened.suggestedFilename()).toMatch(/\.xlsx$/i);
    } else if (opened) {
      // 新窗口导出：地址指向 /export
      expect(opened.url()).toContain('/export');
      await opened.close();
    }
  });

  test('导入：点击导入打开文件选择', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.v-data-table')).toBeVisible();
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: '导入', exact: true }).click();
    expect(await chooser).toBeTruthy();
  });

  test('导出 Zip 触发 zip 下载或 zip 导出请求', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.v-data-table')).toBeVisible();
    const popupOrDownload = Promise.race([
      page.waitForEvent('popup', { timeout: 10_000 }),
      page.waitForEvent('download', { timeout: 10_000 }),
    ]).catch(() => null);
    await page.getByRole('button', { name: '导出' }).click();
    await page.getByText('导出 Zip', { exact: true }).click();
    const opened = await popupOrDownload;
    expect(opened, '导出应打开新窗口或触发下载').toBeTruthy();
    if (opened && 'suggestedFilename' in opened) {
      expect(opened.suggestedFilename()).toMatch(/\.zip$/i);
    } else if (opened) {
      expect(opened.url()).toMatch(/zip/i);
      await opened.close();
    }
  });

  test('导入 Zip（内含 Csv）新增用户并落库', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.v-data-table')).toBeVisible();
    const name = `e2e-zip-${Date.now()}`;
    // 显式主键，避免 Merge 命中已有行
    const id = 9_500_000 + (Date.now() % 90_000);
    const csv = `Id,Name,DisplayName,Password\n${id},${name},Zip导入,admin123\n`;

    const chooserPromise = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: '导入', exact: true }).click();
    await (await chooserPromise).setFiles({
      name: 'users.zip',
      mimeType: 'application/zip',
      buffer: buildZip([{ name: 'users.csv', content: csv }]),
    });

    // C-07：Zip 自动解包导入，结果弹窗给出汇总
    const dialog = page.locator('.v-dialog').filter({ hasText: '导入结果' });
    await expect(dialog).toBeVisible({ timeout: 20_000 });
    await expect(dialog.getByText(/成功/)).toBeVisible();

    // 落库校验：按关键字查接口确认新行存在
    const res = await page.request.get(`/api/Admin/User?q=${encodeURIComponent(name)}`);
    expect(res.ok()).toBeTruthy();
    expect(JSON.stringify(await res.json())).toContain('Zip导入');
  });

  test('新增表单：必填校验阻止提交并给出字段提示', async ({ page }) => {
    await page.goto('/Admin/User');
    await openAddDialog(page);
    await submitDialog(page);
    await expect(page.locator('.v-dialog')).toContainText('不能为空');
    await expect(page.locator('.app-toast')).toContainText('不能为空');
  });

  test('新增表单：填写必填项后保存成功', async ({ page }) => {
    const name = uniqueName('新增用户');
    await page.goto('/Admin/User');
    await openAddDialog(page);
    const dialog = page.locator('.v-dialog');
    await dialog.getByLabel('名称', { exact: true }).fill(name);
    await dialog.getByLabel('昵称', { exact: true }).fill(name);
    // 性别为必填枚举：点击下拉字段后选中“男”
    const genderField = dialog.locator('.v-select').filter({ hasText: '性别' }).first().locator('.v-field');
    await genderField.click({ position: { x: 20, y: 20 } });
    await page.locator('.v-overlay--active').getByText('男', { exact: true }).click();
    await submitDialog(page);
    await expect(page.locator('.app-toast')).toContainText('新增成功');
    await expect(page.getByText(name, { exact: true }).first()).toBeVisible();

    // 清理
    const list = await ctx.get('/api/Admin/User', { params: { pageIndex: 0, pageSize: 100, q: name } });
    const json = await list.json();
    for (const row of json.data ?? []) if (row.name === name) await apiDelete(ctx, `/api/Admin/User/${row.id}`);
  });

  test('新建用户通过 API 后可在列表看到', async ({ page }) => {
    const name = uniqueName('用户');
    const item = await apiCreate(ctx, '/api/Admin/User', {
      Name: name,
      DisplayName: name,
      Password: 'e2e12345',
      Sex: 1,
      Enable: true,
    });
    created.push(`/api/Admin/User/${item.id}`);
    await page.goto('/Admin/User');
    await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
  });
});
