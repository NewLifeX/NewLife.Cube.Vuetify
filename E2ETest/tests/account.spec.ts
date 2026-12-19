import { expect, test } from '@playwright/test';
import { collectPageErrors } from './helpers';

test.describe('账号中心', () => {
  test('个人资料页加载并显示用户名', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/account/profile');
    await expect(page.getByText('个人资料', { exact: true }).first()).toBeVisible();
    await expect(page.getByLabel('用户名')).toHaveValue('admin');
    await expect(page.getByRole('button', { name: '保存', exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('安全设置页展示改密、MFA 与注销入口', async ({ page }) => {
    await page.goto('/account/security');
    await expect(page.getByText('账号安全', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('修改密码', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('二步验证（MFA）', { exact: true })).toBeVisible();
    await expect(page.getByText('第三方账号绑定', { exact: true })).toBeVisible();
    await expect(page.getByText('注销账号', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: '注销账号', exact: true })).toBeVisible();
  });

  test('用户菜单可进入个人资料与安全设置', async ({ page }) => {
    await page.goto('/home');
    await page.getByRole('button', { name: '管理员' }).click();
    await page.getByText('个人中心', { exact: true }).click();
    await page.waitForURL('**/account/profile');

    await page.getByRole('button', { name: '管理员' }).click();
    await page.getByText('安全中心', { exact: true }).click();
    await page.waitForURL('**/account/security');
  });
});
