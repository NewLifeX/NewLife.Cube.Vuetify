import { expect, test, type Page } from '@playwright/test';

/** 开发模式 + 系统管理员：高级菜单的备份/还原/清空入口必须二次确认 */
async function openDevelopAction(page: Page, label: string) {
  await page.getByRole('button', { name: '高级' }).click();
  await page.getByText(label, { exact: true }).click();
  const dialog = page.locator('.v-dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe('清空表 / 备份 / 还原入口', () => {
  test('高级菜单四项均弹出二次确认且取消不执行', async ({ page }) => {
    await page.goto('/Admin/Parameter');
    await expect(page.locator('.v-data-table')).toBeVisible();

    let dialog = await openDevelopAction(page, '清空数据表');
    await expect(dialog).toContainText('将清空当前实体全部数据，且不可恢复，确认继续？');
    await dialog.getByRole('button', { name: '取消', exact: true }).click();
    await expect(dialog).toHaveCount(0);

    dialog = await openDevelopAction(page, '备份数据');
    await expect(dialog).toContainText('确认执行「备份数据」？');
    await dialog.getByRole('button', { name: '取消', exact: true }).click();
    await expect(dialog).toHaveCount(0);

    dialog = await openDevelopAction(page, '备份并导出');
    await expect(dialog).toContainText('确认执行「备份并导出」？');
    await dialog.getByRole('button', { name: '取消', exact: true }).click();
    await expect(dialog).toHaveCount(0);

    dialog = await openDevelopAction(page, '还原备份');
    await expect(dialog).toContainText('确认执行「还原备份」？');
    await dialog.getByRole('button', { name: '取消', exact: true }).click();
    await expect(dialog).toHaveCount(0);
  });
});
