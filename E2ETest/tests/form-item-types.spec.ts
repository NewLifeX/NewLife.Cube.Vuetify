import { expect, test, type Locator, type Page } from '@playwright/test';

async function openAdd(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('.v-data-table')).toBeVisible();
  await page.getByRole('button', { name: '新增', exact: true }).click();
  const dialog = page.locator('.v-dialog:visible');
  await expect(dialog).toBeVisible();
  return dialog;
}

function formField(dialog: Locator, label: string) {
  return dialog.locator('.form-field').filter({ hasText: new RegExp(`^\\s*${label}`) }).first();
}

/** 取消表单；改过字段时先确认丢弃修改 */
async function closeForm(page: Page, dialog: Locator) {
  await dialog.getByRole('button', { name: '取消', exact: true }).click();
  const dirty = page.locator('.v-dialog:visible').filter({ hasText: '有未保存的修改' });
  if (await dirty.isVisible().catch(() => false)) {
    await dirty.getByRole('button', { name: '继续离开', exact: true }).click();
  }
  await expect(page.locator('.v-dialog:visible .form-dialog-card')).toHaveCount(0);
}

test.describe('表单 ItemType 与校验', () => {
  test('用户表单渲染文本/密码/图片/日期/下拉/多选/地区/布尔/数字/HTML', async ({ page }) => {
    const dialog = await openAdd(page, '/Admin/User');

    // 文本
    await expect(dialog.getByLabel('名称', { exact: true })).toBeVisible();
    // 密码
    await expect(dialog.locator('input[type="password"]').first()).toBeVisible();
    // 图片上传
    const avatar = formField(dialog, '头像');
    await expect(avatar.locator('.field-upload')).toBeVisible();
    await expect(avatar.locator('input[type="file"][accept*="image"]')).toBeAttached();
    await expect(avatar.getByRole('button', { name: '上传', exact: true })).toBeVisible();
    // 日期
    await expect(formField(dialog, '生日').locator('input[type="date"]')).toBeAttached();
    // 枚举下拉（性别）与映射型主角色（新版元数据为 field-map）
    await expect(formField(dialog, '性别').locator('.v-select')).toBeVisible();
    await expect(formField(dialog, '角色').locator('.field-map')).toBeVisible();
    // 数据源多选（角色组）
    const roleIds = formField(dialog, '角色组').locator('.v-select');
    await roleIds.click();
    const overlay = page.locator('.v-overlay--active');
    await overlay.getByText('管理员', { exact: true }).first().click();
    await overlay.getByText('游客', { exact: true }).first().click();
    await page.keyboard.press('Escape');
    await expect(formField(dialog, '角色组').locator('.v-chip')).toHaveCount(2);
    // 地区四级级联
    await expect(formField(dialog, '地区').locator('.field-area .v-select')).toHaveCount(4);
    // 布尔开关
    await expect(formField(dialog, '启用').locator('.v-switch')).toBeVisible();
    // 数字
    await expect(formField(dialog, '年龄').locator('input[type="number"]')).toBeAttached();
    // HTML 富文本（textarea + 预览）
    const remark = formField(dialog, '备注');
    await expect(remark.locator('textarea')).toBeAttached();
    await expect(remark.getByRole('button', { name: '预览', exact: true })).toBeVisible();

    await closeForm(page, dialog);
  });

  test('参数表单渲染大文本与必填下拉，并阻止空提交', async ({ page }) => {
    const dialog = await openAdd(page, '/Admin/Parameter');

    await expect(formField(dialog, '名称').locator('input').first()).toBeVisible();
    await expect(formField(dialog, '长数值').locator('textarea')).toBeAttached();
    await expect(formField(dialog, '种类').locator('.v-select')).toBeVisible();
    await expect(formField(dialog, '启用').locator('.v-switch')).toBeVisible();
    await expect(formField(dialog, '扩展2').locator('input[type="number"]')).toBeAttached();

    await dialog.getByRole('button', { name: '确定', exact: true }).click();
    await expect(dialog.locator('.form-field').filter({ hasText: '名称不能为空' })).toBeVisible();
    await expect(dialog.locator('.form-field').filter({ hasText: '种类不能为空' })).toBeVisible();
    await expect(page.locator('.app-toast')).toContainText('不能为空');

    await closeForm(page, dialog);
  });

  test('访问规则表单按时长控件渲染时分秒', async ({ page }) => {
    const dialog = await openAdd(page, '/Admin/AccessRule');
    const cycle = formField(dialog, '限流时间');
    await expect(cycle.locator('.field-timespan')).toBeVisible();
    await expect(cycle.locator('input[type="number"]')).toHaveCount(3);
    await closeForm(page, dialog);
  });

  test('后端 fieldErrors 回填到对应字段', async ({ page }) => {
    await page.route('**/api/Admin/User', async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 400,
          message: '添加失败！名称已存在',
          data: null,
          fieldErrors: [{ field: 'Name', message: '名称已存在' }],
        }),
      });
    });

    const dialog = await openAdd(page, '/Admin/User');
    await dialog.getByLabel('名称', { exact: true }).fill('field-error-user');
    await formField(dialog, '性别').locator('.v-select .v-field').click();
    await page.locator('.v-overlay--active').getByText('男', { exact: true }).click();
    await dialog.getByRole('button', { name: '确定', exact: true }).click();

    await expect(dialog.locator('.form-field').filter({ hasText: '名称已存在' })).toBeVisible();
    await expect(page.locator('.app-toast')).toContainText('名称已存在');
    await closeForm(page, dialog);
    await page.unroute('**/api/Admin/User');
  });
});
