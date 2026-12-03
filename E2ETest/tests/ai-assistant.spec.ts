import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { collectPageErrors } from './helpers';

let ctx: APIRequestContext;
let originalAiSwitch = false;

/** 确保演示库开启 AISwitch；结束时恢复原值，避免污染其他用例 */
test.beforeAll(async ({ playwright, baseURL }) => {
  ctx = await playwright.request.newContext({ baseURL, storageState: '.auth/admin.json' });
  const res = await ctx.get('/api/Admin/Cube');
  expect(res.ok()).toBeTruthy();
  const json = await res.json();
  originalAiSwitch = !!json.data?.aiSwitch;
  if (!originalAiSwitch) {
    json.data.aiSwitch = true;
    const put = await ctx.put('/api/Admin/Cube', { data: json.data });
    expect(put.ok(), `PUT /api/Admin/Cube HTTP ${put.status()}`).toBeTruthy();
  }
});

test.afterAll(async () => {
  try {
    const res = await ctx.get('/api/Admin/Cube');
    const json = await res.json();
    if (!!json.data?.aiSwitch !== originalAiSwitch) {
      json.data.aiSwitch = originalAiSwitch;
      await ctx.put('/api/Admin/Cube', { data: json.data });
    }
  } finally {
    await ctx.dispose();
  }
});

/** 打开 AI 助手面板（悬浮球依赖站点配置异步返回，首屏多请求并发时给足等待时间） */
async function openAiPanel(page: Page) {
  const fab = page.locator('.ai-fab');
  await expect(fab).toBeVisible({ timeout: 15000 });
  await fab.click();
  await expect(page.locator('.ai-panel')).toBeVisible();
}

/** 在面板输入并发送 */
async function sendMessage(page: Page, text: string) {
  await page.locator('.ai-panel-footer textarea:not([aria-hidden="true"])').fill(text);
  await page.locator('.ai-send').click();
}

/** 最后一条助手气泡 */
function lastBubble(page: Page) {
  return page.locator('.ai-panel .ai-msg .ai-bubble').last();
}

test.describe('AI 助手', () => {
  test('AISwitch 开启时登录后显示悬浮球并可打开面板', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/');
    await openAiPanel(page);

    await expect(page.locator('.ai-welcome')).toContainText('魔方 AI 助手');
    await expect(page.locator('.ai-panel-footer textarea:not([aria-hidden="true"])')).toBeVisible();
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('快捷指令按页面类型显示：列表页提供分析与诊断', async ({ page }) => {
    await page.goto('/School/Student');
    await openAiPanel(page);

    const quick = page.locator('.ai-quick .v-btn');
    await expect(quick).toHaveCount(2);
    await expect(quick.nth(0)).toContainText('分析当前数据');
    await expect(quick.nth(1)).toContainText('系统诊断');
  });

  test('AI 回复按增量逐段渲染（流式输出）', async ({ page }) => {
    await page.addInitScript(() => {
      const original = window.fetch;
      window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        if (!url.includes('/Ai/AiChat')) return original(input, init);

        const encoder = new TextEncoder();
        let controller!: ReadableStreamDefaultController<Uint8Array>;
        const stream = new ReadableStream<Uint8Array>({
          start(c) {
            controller = c;
          },
        });
        const send = (content: string) =>
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'content_delta', content })}\n\n`));
        setTimeout(() => send('# 第一段\n\n正在分析'), 200);
        setTimeout(() => send('\n\n## 第二段\n\n分析完成'), 3000);
        setTimeout(() => controller.close(), 3400);

        return Promise.resolve(new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }));
      };
    });

    await page.goto('/');
    await openAiPanel(page);
    await sendMessage(page, '分析当前列表数据');

    const bubble = lastBubble(page);
    await expect(bubble).toContainText('第一段', { timeout: 6000 });
    await expect(bubble).not.toContainText('第二段');
    await expect(bubble).toContainText('第二段', { timeout: 10000 });
  });

  test('AI 回复的 Markdown 正常渲染且不铺满全屏', async ({ page }) => {
    await page.route('**/Ai/AiChat', async (route) => {
      const markdown = '# 分析结果\n\n当前共有 **2** 条记录。\n\n```js\nconsole.log(1)\n```';
      const body = [{ type: 'content_delta', content: markdown }, { type: 'message_done' }]
        .map((event) => `data: ${JSON.stringify(event)}\n\n`)
        .join('');
      await route.fulfill({ status: 200, contentType: 'text/event-stream', body });
    });

    await page.goto('/');
    await openAiPanel(page);
    await sendMessage(page, '分析当前列表数据');

    const bubble = lastBubble(page);
    await expect(bubble.locator('h1')).toHaveText('分析结果');
    await expect(bubble.locator('strong')).toHaveText('2');
    await expect(bubble.locator('pre code')).toContainText('console.log(1)');
    await expect(page.locator('.ai-panel')).not.toContainText('请确认 AI 服务已启用');
  });

  test('工具调用卡片展示名称与完成状态', async ({ page }) => {
    await page.route('**/Ai/AiChat', async (route) => {
      const body = [
        { type: 'tool_call_start', toolCallId: 't1', name: 'get_data_context' },
        { type: 'tool_call_done', toolCallId: 't1', name: 'get_data_context', result: '{}' },
        { type: 'content_delta', content: '已获取上下文' },
        { type: 'message_done' },
      ]
        .map((event) => `data: ${JSON.stringify(event)}\n\n`)
        .join('');
      await route.fulfill({ status: 200, contentType: 'text/event-stream', body });
    });

    await page.goto('/School/Student');
    await openAiPanel(page);
    await sendMessage(page, '分析当前列表数据');

    const tool = page.locator('.ai-panel .ai-tool').first();
    await expect(tool).toContainText('get_data_context');
    await expect(tool).toHaveClass(/ai-tool-done/);
    await expect(lastBubble(page)).toContainText('已获取上下文');
  });

  test('fill_form 工具结果可智能填充新增表单', async ({ page }) => {
    const values = { Name: 'AI填写_Test' };
    await page.route('**/Ai/AiChat', async (route) => {
      const body = [
        { type: 'tool_call_start', toolCallId: 'f1', name: 'fill_form' },
        {
          type: 'tool_call_done',
          toolCallId: 'f1',
          name: 'fill_form',
          result: JSON.stringify({ kind: 'fill_form', values }),
        },
        { type: 'message_done' },
      ]
        .map((event) => `data: ${JSON.stringify(event)}\n\n`)
        .join('');
      await route.fulfill({ status: 200, contentType: 'text/event-stream', body });
    });

    await page.goto('/School/Student');
    await openAiPanel(page);
    await sendMessage(page, '帮我填写当前表单');

    const dialog = page.locator('.v-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('名称', { exact: true })).toHaveValue(values.Name);
    await expect(page.locator('.app-toast')).toContainText('AI 已预填');
  });
});
