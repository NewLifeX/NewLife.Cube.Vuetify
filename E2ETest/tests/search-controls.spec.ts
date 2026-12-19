import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { apiCreate, apiDelete, apiRows, createUserApi, unique6 } from './helpers';

let ctx: APIRequestContext;
const created: string[] = [];

test.beforeAll(async ({ playwright, baseURL }) => {
  ctx = await playwright.request.newContext({ baseURL, storageState: '.auth/admin.json' });
});

test.afterAll(async () => {
  for (const path of created.reverse()) await apiDelete(ctx, path);
  await ctx.dispose();
});

/** 查询参数名由 /meta 下发（PascalCase），按大小写不敏感匹配 */
function urlHas(url: string, text: string) {
  return decodeURIComponent(url).toLowerCase().includes(text.toLowerCase());
}

/** 在搜索区展开全部条件 */
async function expandSearch(page: Page) {
  const expand = page.locator('.search-bar').getByRole('button', { name: '展开', exact: true });
  if (await expand.isVisible().catch(() => false)) await expand.click();
}

/** 搜索区下拉控件本体（点 .v-field，避免 .v-field__input 拦截点击） */
function searchSelect(page: Page, label: string) {
  return page
    .locator('.search-bar .v-input')
    .filter({ hasText: new RegExp(`^${label}`) })
    .first()
    .locator('.v-field');
}

/** 打开下拉并选择一项（多选时不自动关闭，由调用方按 Escape） */
async function pickOption(page: Page, label: string, option: string) {
  await searchSelect(page, label).click();
  const overlay = page.locator('.v-overlay--active');
  await overlay.getByText(option, { exact: true }).first().click();
}

async function search(page: Page) {
  await page.locator('.search-bar').getByRole('button', { name: '搜索', exact: true }).click();
}

test.describe('搜索区控件（真实 /meta）', () => {
  test('搜索区按布尔/枚举/数据源多选/日期区间/地区渲染控件', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.v-data-table')).toBeVisible();
    await expandSearch(page);

    const bar = page.locator('.search-bar');
    await expect(bar.getByLabel('在线', { exact: true })).toBeVisible();
    await expect(bar.getByLabel('启用', { exact: true })).toBeVisible();
    await expect(bar.getByLabel('性别', { exact: true })).toBeVisible();
    await expect(bar.getByLabel('角色', { exact: true })).toBeVisible();
    await expect(bar.getByLabel('部门', { exact: true })).toBeVisible();
    await expect(bar.getByPlaceholder('开始')).toBeVisible();
    await expect(bar.getByPlaceholder('结束')).toBeVisible();
    await expect(bar.locator('.field-area .v-select')).toHaveCount(3);
  });

  test('布尔条件提交 enable=false 且列表只显示停用行', async ({ page }) => {
    const name = unique6('bool');
    const item = await createUserApi(ctx, name, { Enable: false });
    created.push(`/api/Admin/User/${item.id}`);

    await page.goto('/Admin/User');
    await expect(page.locator('.v-data-table')).toBeVisible();
    await expandSearch(page);
    await pickOption(page, '启用', '否');

    const wait = page.waitForResponse(
      (res) => res.url().includes('/api/Admin/User') && urlHas(res.url(), 'enable=false') && res.request().method() === 'GET',
    );
    await search(page);
    const response = await wait;
    const json = await response.json();
    const rows = (json.data ?? []).filter((row: Record<string, unknown>) => row.name === name);
    expect(rows).toHaveLength(1);
    expect(rows[0].enable).toBe(false);

    // 列表单元格把布尔渲染为行内开关；停用用户为未选中
    const row = page.locator('.v-data-table tbody tr', { hasText: name }).first();
    await expect(row.locator('.v-switch input[type="checkbox"]')).not.toBeChecked();
  });

  test('枚举单选提交 sex=1 并过滤掉女性', async ({ page }) => {
    const prefix = unique6('sex');
    const male = await createUserApi(ctx, `${prefix}-male`, { Sex: 1 });
    const female = await createUserApi(ctx, `${prefix}-female`, { Sex: 2 });
    created.push(`/api/Admin/User/${male.id}`, `/api/Admin/User/${female.id}`);

    await page.goto('/Admin/User');
    await expect(page.locator('.v-data-table')).toBeVisible();
    await expandSearch(page);
    await pickOption(page, '性别', '男');

    const wait = page.waitForResponse(
      (res) => res.url().includes('/api/Admin/User') && urlHas(res.url(), 'sex=1'),
    );
    await search(page);
    const json = await (await wait).json();
    const names = (json.data ?? []).map((row: Record<string, unknown>) => row.name);
    expect(names).toContain(`${prefix}-male`);
    expect(names).not.toContain(`${prefix}-female`);
    await expect(page.locator('.v-data-table tbody tr', { hasText: `${prefix}-female` })).toHaveCount(0);
    await expect(page.locator('.v-data-table tbody tr', { hasText: `${prefix}-male` })).toContainText('男');
  });

  test('数据源多选提交逗号串并过滤角色', async ({ page }) => {
    const name = unique6('roles');
    const user = await createUserApi(ctx, name, { RoleIds: '1,4' });
    created.push(`/api/Admin/User/${user.id}`);

    await page.goto('/Admin/User');
    await expect(page.locator('.v-data-table')).toBeVisible();
    await expandSearch(page);

    await searchSelect(page, '角色').click();
    const overlay = page.locator('.v-overlay--active');
    await overlay.getByText('管理员', { exact: true }).first().click();
    await overlay.getByText('游客', { exact: true }).first().click();
    await page.keyboard.press('Escape');

    const wait = page.waitForResponse(
      (res) => res.url().includes('/api/Admin/User') && urlHas(res.url(), 'roleId=1,4'),
    );
    await search(page);
    const json = await (await wait).json();
    expect((json.data ?? []).map((row: Record<string, unknown>) => row.name)).toContain(name);
  });

  test('布尔条件过滤后重置恢复全量', async ({ page }) => {
    const name = unique6('kw');
    const item = await createUserApi(ctx, name, { Enable: false });
    created.push(`/api/Admin/User/${item.id}`);

    await page.goto('/Admin/User');
    await expect(page.locator('.v-data-table')).toBeVisible();
    await expandSearch(page);
    await pickOption(page, '启用', '否');

    const wait = page.waitForResponse(
      (res) => res.url().includes('/api/Admin/User') && urlHas(res.url(), 'enable=false'),
    );
    await search(page);
    const json = await (await wait).json();
    expect((json.data ?? []).map((row: Record<string, unknown>) => row.name)).toContain(name);
    expect((json.data ?? []).every((row: Record<string, unknown>) => row.enable === false)).toBe(true);
    await expect(page.locator('.v-data-table tbody tr', { hasText: name })).toBeVisible();
    const filteredRows = await page.locator('.v-data-table tbody tr').count();

    const reset = page.waitForResponse(
      (res) =>
        res.url().includes('/api/Admin/User') &&
        !urlHas(res.url(), 'enable=false') &&
        res.request().method() === 'GET',
    );
    await page.locator('.search-bar').getByRole('button', { name: '重置', exact: true }).click();
    await reset;
    await expect.poll(async () => page.locator('.v-data-table tbody tr').count()).toBeGreaterThan(filteredRows);
  });

  test('日期区间提交 dtStart/dtEnd 并包含新建记录', async ({ page }) => {
    const name = unique6('date');
    const role = await apiCreate(ctx, '/api/Admin/Role', {
      Name: name,
      Type: 2,
      Enable: true,
      DataScope: 0,
      Sort: 1,
      Ex1: 0,
      Ex2: 0,
      Ex3: 0,
    });
    created.push(`/api/Admin/Role/${role.id}`);
    const today = new Date();
    const start = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const tomorrow = new Date(today.getTime() + 86_400_000);
    const end = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;

    await page.goto('/Admin/Role');
    await expect(page.locator('.v-data-table')).toBeVisible();
    await expandSearch(page);
    await page.locator('.search-bar').getByPlaceholder('开始').fill(start);
    await page.locator('.search-bar').getByPlaceholder('结束').fill(end);

    const wait = page.waitForResponse(
      (res) => urlHas(res.url(), `dtStart=${start}`) && urlHas(res.url(), `dtEnd=${end}`),
    );
    await search(page);
    const json = await (await wait).json();
    expect((json.data ?? []).some((row: Record<string, unknown>) => row.name === name)).toBe(true);
  });

  test('地区级联选择省市区后提交 areaId 并过滤', async ({ page }) => {
    const name = unique6('area');
    const item = await createUserApi(ctx, name, { AreaId: 110101 });
    created.push(`/api/Admin/User/${item.id}`);

    await page.goto('/Admin/User');
    await expect(page.locator('.v-data-table')).toBeVisible();
    await expandSearch(page);

    const area = page.locator('.search-bar .field-area');
    await area.locator('.v-select').nth(0).locator('.v-field').click();
    await expect(page.locator('.v-overlay--active').getByText('北京', { exact: true }).first()).toBeVisible();
    await page.locator('.v-overlay--active').getByText('北京', { exact: true }).first().click();
    await area.locator('.v-select').nth(1).locator('.v-field').click();
    await expect(page.locator('.v-overlay--active').getByText('市辖区', { exact: true }).first()).toBeVisible();
    await page.locator('.v-overlay--active').getByText('市辖区', { exact: true }).first().click();
    await area.locator('.v-select').nth(2).locator('.v-field').click();
    await expect(page.locator('.v-overlay--active').getByText('东城', { exact: true }).first()).toBeVisible();
    await page.locator('.v-overlay--active').getByText('东城', { exact: true }).first().click();

    const wait = page.waitForResponse((res) => urlHas(res.url(), 'areaId=110101'));
    await search(page);
    const json = await (await wait).json();
    expect((json.data ?? []).map((row: Record<string, unknown>) => row.name)).toContain(name);
    await expect(page.locator('.v-data-table tbody tr', { hasText: name })).toContainText('东城');
  });

  test('布尔在线条件提交 online=true', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.v-data-table')).toBeVisible();
    await expandSearch(page);
    await pickOption(page, '在线', '是');

    const wait = page.waitForResponse((res) => res.url().includes('/api/Admin/User') && urlHas(res.url(), 'online=true'));
    await search(page);
    const json = await (await wait).json();
    expect(Array.isArray(json.data)).toBe(true);

    // 在线账号必然少于全量用户，证明服务端确实按条件过滤而非忽略参数
    const all = await apiRows(ctx, '/api/Admin/User');
    expect(json.data.length).toBeLessThan(all.length);
  });
});
