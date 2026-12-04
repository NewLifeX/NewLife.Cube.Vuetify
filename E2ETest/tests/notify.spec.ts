import { expect, test, type APIRequestContext } from '@playwright/test';
import { unique6 } from './helpers';

let ctx: APIRequestContext;
const notificationIds: Array<string | number> = [];

test.beforeAll(async ({ playwright, baseURL }) => {
  ctx = await playwright.request.newContext({ baseURL, storageState: '.auth/admin.json' });
});

test.afterAll(async () => {
  for (const id of notificationIds) {
    await ctx.post('/Notify/Delete', { data: { id } }).catch(() => undefined);
  }
  await ctx.dispose();
});

async function unreadCount() {
  const res = await ctx.get('/Notify/Count');
  expect(res.ok()).toBeTruthy();
  return (await res.json()).data.count as number;
}

test.describe('通知铃铛与消息中心', () => {
  test('铃铛显示未读数、最近消息，消息中心三栏可标记已读', async ({ page }) => {
    const title = unique6('notify');
    await ctx.post('/api/Admin/NotificationSend/Send', {
      data: {
        title,
        content: 'E2E 通知正文',
        category: 'System',
        level: 'Info',
        channels: ['InApp'],
        toAdmins: true,
      },
    });

    const list = await ctx.get('/Notify/List', { params: { pageIndex: 1, pageSize: 50, key: title } });
    const listJson = await list.json();
    const hit = (listJson.data?.items ?? []).find((item: Record<string, unknown>) => item.title === title);
    expect(hit, '发送后应出现在站内信列表').toBeTruthy();
    notificationIds.push(hit.id);

    const before = await unreadCount();
    await page.goto('/home');
    const bell = page.getByRole('button', { name: '通知', exact: true }).first();
    await expect(bell.locator('.v-badge__badge')).toHaveText(String(before));

    await bell.click();
    await expect(page.locator('.notify-bell__list')).toContainText(title);

    await page.getByRole('button', { name: '查看全部' }).click();
    await page.waitForURL('**/notify');
    await expect(page.locator('.notify-pane')).toHaveCount(3);

    const row = page.locator('.notify-row').filter({ hasText: title }).first();
    await expect(row).toBeVisible();
    await expect(row).toHaveClass(/is-unread/);
    await row.click();
    await expect(page.locator('.notify-detail-title')).toHaveText(title);

    await page.locator('.notify-detail-actions').getByRole('button', { name: '标为已读', exact: true }).click();
    await expect(row).not.toHaveClass(/is-unread/);
    await expect.poll(unreadCount).toBe(before - 1);

    // 已读筛选仍能看到该消息
    await page.locator('.notify-filter__read').getByRole('button', { name: '已读', exact: true }).click();
    await expect(page.locator('.notify-row').filter({ hasText: title })).toBeVisible();
  });
});
