import { expect, type APIRequestContext, type Page } from '@playwright/test';

export const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:7122';

/** 生成带唯一后缀的测试数据名称，避免与真实数据冲突 */
export function uniqueName(prefix = 'E2E') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * 收集页面异常。
 * 忽略“Failed to load resource”，可选的图表/辅助接口在部分页面本来就可能不存在。
 */
export function collectPageErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (text.includes('Failed to load resource')) return;
    errors.push(`console: ${text}`);
  });
  return errors;
}

/** 等待 Vuetify 全局轻提示出现 */
export async function expectToast(page: Page, text: string | RegExp) {
  const message = page.locator('.app-toast').filter({ hasText: text }).first();
  await expect(message).toBeVisible();
}

/** 登录（默认 admin/admin） */
export async function login(page: Page, username = 'admin', password = 'admin') {
  await page.goto('/login');
  await page.getByPlaceholder('请输入用户名').fill(username);
  await page.getByPlaceholder('请输入密码').fill(password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
}

/** 展开左侧菜单分组（已展开时不再点击，避免收起） */
export async function openMenuGroup(page: Page, name: string) {
  const drawer = page.locator('.v-navigation-drawer');
  await drawer.getByRole('option', { name, exact: true }).first().click();
}

/** 点击左侧菜单项 */
export async function clickMenu(page: Page, group: string, item: string) {
  const drawer = page.locator('.v-navigation-drawer');
  const target = drawer.getByRole('option', { name: item, exact: true }).first();
  if (!(await target.isVisible().catch(() => false))) await openMenuGroup(page, group);
  await target.click();
}

/** 打开新增弹窗并返回弹窗定位器 */
export async function openAddDialog(page: Page) {
  await page.getByRole('button', { name: '新增', exact: true }).click();
  const dialog = page.locator('.v-dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

/** 在弹窗内按标签填写文本 */
export async function fillDialogInput(page: Page, label: string, value: string) {
  await page.locator('.v-dialog').getByLabel(label, { exact: true }).fill(value);
}

/** 提交弹窗 */
export async function submitDialog(page: Page) {
  await page.locator('.v-dialog').getByRole('button', { name: '确定', exact: true }).click();
}

/** 返回表格数据行（排除空数据行） */
export function tableRows(page: Page) {
  return page.locator('.v-data-table tbody tr').filter({ hasNotText: 'No data available' });
}

/** 通过 API 创建数据，要求返回 code=0 */
export async function apiCreate(ctx: APIRequestContext, path: string, data: Record<string, unknown>) {
  const res = await ctx.post(path, { data });
  expect(res.ok(), `POST ${path} HTTP ${res.status()}`).toBeTruthy();
  const json = await res.json();
  expect(json.code, `POST ${path}: ${JSON.stringify(json)}`).toBe(0);
  return json.data;
}

/** 通过 API 删除数据（容忍已不存在） */
export async function apiDelete(ctx: APIRequestContext, path: string) {
  const res = await ctx.delete(path);
  return res.ok();
}

/** 通过 API 查询列表 */
export async function apiList(ctx: APIRequestContext, path: string, params: Record<string, unknown> = {}) {
  const res = await ctx.get(path, { params: { pageIndex: 0, pageSize: 100, ...params } });
  expect(res.ok(), `GET ${path} HTTP ${res.status()}`).toBeTruthy();
  const json = await res.json();
  expect(json.code, `GET ${path}: ${JSON.stringify(json)}`).toBe(0);
  return json;
}

/** 创建测试班级，返回实体 */
export async function createClass(ctx: APIRequestContext, name: string) {
  return apiCreate(ctx, '/api/School/Class', { Name: name, Enable: true });
}

/** 创建测试学生，返回实体 */
export async function createStudent(ctx: APIRequestContext, name: string, classId = 0) {
  return apiCreate(ctx, '/api/School/Student', {
    Name: name,
    ClassId: classId,
    Sex: 1,
    Age: 18,
    Weight: 60.5,
    Amount: 100.5,
    Enable: true,
  });
}

/** 本轮验收统一数据前缀：e2e6-${时间戳}-随机串 */
export function unique6(label = '') {
  const suffix = Math.random().toString(36).slice(2, 6);
  return `e2e6-${label}${label ? '-' : ''}${Date.now()}-${suffix}`;
}

/** 查询实体列表并返回 data 数组 */
export async function apiRows(
  ctx: APIRequestContext,
  path: string,
  params: Record<string, unknown> = {},
): Promise<Array<Record<string, unknown>>> {
  const res = await ctx.get(path, { params: { pageIndex: 1, pageSize: 100, ...params } });
  expect(res.ok(), `GET ${path} HTTP ${res.status()}`).toBeTruthy();
  const json = await res.json();
  expect(json.code, `GET ${path}: ${JSON.stringify(json)}`).toBe(0);
  return Array.isArray(json.data) ? json.data : [];
}

/** 按关键字查询后清理所有匹配行（仅用于本轮自建数据） */
export async function deleteByKeyword(ctx: APIRequestContext, path: string, keyword: string) {
  const rows = await apiRows(ctx, path, { q: keyword });
  for (const row of rows) {
    const id = row.id ?? row.Id;
    if (id !== undefined && id !== null && id !== '') await apiDelete(ctx, `${path}/${id}`);
  }
}

/** 创建用户（关键字/角色/登录次数可指定），返回实体 */
export async function createUserApi(
  ctx: APIRequestContext,
  name: string,
  extra: Record<string, unknown> = {},
) {
  return apiCreate(ctx, '/api/Admin/User', {
    Name: name,
    DisplayName: name,
    Password: 'e2e12345',
    Sex: 1,
    Enable: true,
    ...extra,
  });
}

/** 创建字典参数，返回实体 */
export async function createParameterApi(ctx: APIRequestContext, name: string, extra: Record<string, unknown> = {}) {
  return apiCreate(ctx, '/api/Admin/Parameter', {
    Name: name,
    Kind: 0,
    Enable: true,
    Ex1: 0,
    Ex2: 0,
    Ex3: 0,
    ...extra,
  });
}
