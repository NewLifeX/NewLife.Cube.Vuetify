import { expect, test } from '@playwright/test';
import { collectPageErrors } from './helpers';

test.describe('配置页与错误页', () => {
  test('配置页按元数据渲染字段与保存入口', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/School/TestConfig');
    await expect(page.getByText('测试配置', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: '保存', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '重置', exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('403 页面展示无权限提示', async ({ page }) => {
    await page.goto('/403');
    await expect(page.getByText('没有访问权限', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '返回首页' })).toBeVisible();
  });

  test('404 页面展示不存在提示', async ({ page }) => {
    await page.goto('/404');
    await expect(page.getByText('页面不存在', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '返回首页' })).toBeVisible();
  });
});
