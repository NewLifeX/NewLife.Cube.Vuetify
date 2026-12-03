import { expect, test } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

test.describe('认证增强能力', () => {
  test('登录配置开启验证码/租户/OAuth 时展示对应控件', async ({ page }) => {
    await page.route('**/Auth/LoginConfig', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 0,
          data: {
            login: { password: true, captcha: true, sms: false, mail: false },
            oauth: [{ name: 'github', nickName: 'GitHub', logo: '' }],
            enableTenant: true,
            code: '',
          },
        }),
      });
    });
    await page.route('**/Auth/Captcha', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 0,
          data: {
            captchaId: 'captcha-1',
            image: '<svg xmlns="http://www.w3.org/2000/svg" width="108" height="40"><text x="8" y="24">1+1</text></svg>',
          },
        }),
      });
    });

    await page.goto('/login');
    await expect(page.getByPlaceholder('请输入验证码')).toBeVisible();
    await expect(page.locator('.captcha-svg svg')).toBeVisible();
    await expect(page.getByPlaceholder('请输入租户编码')).toBeVisible();
    await expect(page.getByRole('button', { name: /GitHub/ })).toBeVisible();
  });

  test('登录返回 mfa_required 时弹出二步验证对话框', async ({ page }) => {
    await page.route('**/Auth/Challenge', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: -1, message: 'no challenge' }) });
    });
    await page.route('**/Auth/Login', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ code: 0, message: 'mfa_required:token-1', data: null }),
      });
    });

    await page.goto('/login');
    await page.getByPlaceholder('请输入用户名').fill('admin');
    await page.getByPlaceholder('请输入密码').fill('admin');
    await page.getByRole('button', { name: '登录', exact: true }).click();

    const dialog = page.locator('.v-dialog');
    await expect(dialog).toContainText('二步验证');
    await expect(dialog.getByPlaceholder('请输入 Authenticator 验证码或备用码')).toBeVisible();
  });

  test('账号未激活时提示并给出重新发送入口', async ({ page }) => {
    await page.route('**/Auth/Challenge', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: -1, message: 'no challenge' }) });
    });
    await page.route('**/Auth/Login', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 0,
          message: '账号未激活',
          data: { pendingActivation: true, channels: ['mail'] },
        }),
      });
    });

    await page.goto('/login');
    await page.getByPlaceholder('请输入用户名').fill('admin');
    await page.getByPlaceholder('请输入密码').fill('admin');
    await page.getByRole('button', { name: '登录', exact: true }).click();

    await expect(page.getByText('账号尚未激活，请先完成激活后再登录')).toBeVisible();
    await expect(page.getByRole('button', { name: '重新发送激活信息' })).toBeVisible();
  });
});
