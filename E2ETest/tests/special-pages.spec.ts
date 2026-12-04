import { expect, test } from '@playwright/test';
import { collectPageErrors } from './helpers';

/**
 * H-05 / H-06：后端菜单沿用 MVC 路径（/Admin/File、/Cube/Widget、/Admin/NotificationSend），
 * 皮肤把这三个入口映射到 SPA 专用页，避免落到“页面暂不支持”。
 */
const specialPages = [
  { path: '/Admin/File', title: '文件管理' },
  { path: '/Admin/Db', title: '数据库连接' },
  { path: '/Admin/Lov', title: '值集' },
  { path: '/Cube/Widget', title: '工作台部件' },
  { path: '/Admin/NotificationSend', title: '通知发送' },
];

test.describe('特殊管理页入口', () => {
  test('组件库内置文案跟随界面语言（J-01）', async ({ page }) => {
    await page.goto('/Admin/Lov');
    await expect(page.getByLabel('分页导航').first()).toBeVisible();
  });

  for (const item of specialPages) {
    test(`${item.path} 打开 ${item.title} 专用页`, async ({ page }) => {
      const errors = collectPageErrors(page);
      await page.goto(item.path);
      await expect(page.getByText(item.title, { exact: true }).first()).toBeVisible();
      await expect(page.getByText('页面暂不支持')).toHaveCount(0);
      expect(errors, errors.join('\n')).toEqual([]);
    });
  }
});
