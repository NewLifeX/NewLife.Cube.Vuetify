/**
 * README 界面截图采集脚本（Vuetify）
 *
 * 用法：
 *   1. 构建前端：cd NewLife.Cube.Vuetify/web && pnpm build
 *   2. 构建宿主：dotnet build UserCenter/UserCenter.csproj（前端产物嵌入程序集）
 *   3. 启动示例站：Bin/UserCenter/UserCenter.exe --urls http://localhost:7122
 *   4. cd E2ETest && node screenshots/capture.mjs
 *
 * 产物：Doc/screenshots/{zh-CN,en-US}/*.png（桌面 1728×900，移动端 390×844；登录页按卡片裁剪）
 * 演示数据通过 /api/Admin/User 写入（用户名 demo_ 前缀，截图后按返回主键清理）。
 * 页面正文以中文为主，英文目录复用中文截图。
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.E2E_BASE_URL || 'http://localhost:7122';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..', '..');
const OUT_ROOT = path.join(REPO_ROOT, 'Doc', 'screenshots');
const LANG_KEY = 'cube.vuetify.lang';
const THEME_KEY = 'cube.vuetify.theme';
const DESKTOP = { width: 1728, height: 900 };
const MOBILE = { width: 390, height: 844 };

const SEED_USERS = [
  { Name: 'demo_zhangming', DisplayName: '张明', Sex: 1, Age: 28, Mobile: '13800000001', Enable: true },
  { Name: 'demo_lijing', DisplayName: '李静', Sex: 2, Age: 32, Mobile: '13800000002', Enable: true },
  { Name: 'demo_wanghao', DisplayName: '王浩', Sex: 1, Age: 35, Mobile: '13800000003', Enable: true },
  { Name: 'demo_zhaoxue', DisplayName: '赵雪', Sex: 2, Age: 26, Mobile: '13800000004', Enable: true },
  { Name: 'demo_chenchen', DisplayName: '陈晨', Sex: 1, Age: 30, Mobile: '13800000005', Enable: true },
  { Name: 'demo_zhouyue', DisplayName: '周悦', Sex: 2, Age: 24, Mobile: '13800000006', Enable: true },
];

/** 列表列偏好（localStorage：cube.vuetify.columns.{uid}:/Admin/User），只保留核心列 */
const COLUMN_PREFS = {
  hidden: ['Id', 'AvatarImage', 'Mail', 'AreaName', 'RoleNames', 'DepartmentName', 'Logins', 'LastLogin', 'OnlineTime'],
  order: ['Name', 'DisplayName', 'Sex', 'Mobile', 'RoleName', 'Enable'],
};

const AI_ANSWER = [
  '## 用户数据概览',
  '',
  '当前列表共 **6** 名用户，平均年龄 29.2 岁，全部处于启用状态。',
  '',
  '| 指标 | 数值 |',
  '| --- | --- |',
  '| 用户总数 | 6 |',
  '| 平均年龄 | 29.2 |',
  '| 启用比例 | 100% |',
  '',
  '> 建议按角色与部门维度继续下钻，定位长期未登录账号。',
].join('\n');

const log = (...args) => console.log('[shots]', ...args);

async function settle(page, ms = 600) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(ms);
}

async function shot(page, dir, name, clip) {
  await page.mouse.move(0, 0);
  const file = path.join(dir, `${name}.png`);
  await page.screenshot({ path: file, animations: 'disabled', ...(clip ? { clip } : {}) });
  const size = fs.statSync(file).size;
  log(`${path.basename(path.dirname(file))}/${name}.png ${(size / 1024).toFixed(0)} KB`);
  return { name, file, size };
}

/** 登录页只保留卡片与少量留白，避免大片背景占满图 */
async function shotLogin(page, dir) {
  const box = await page.locator('.login-card').boundingBox().catch(() => null);
  if (!box) return shot(page, dir, 'login');
  const pad = 48;
  const viewport = page.viewportSize();
  const clip = {
    x: Math.max(0, Math.round(box.x - pad)),
    y: Math.max(0, Math.round(box.y - pad)),
    width: Math.round(box.width + pad * 2),
    height: Math.round(box.height + pad * 2),
  };
  if (viewport) {
    clip.width = Math.min(clip.width, viewport.width - clip.x);
    clip.height = Math.min(clip.height, viewport.height - clip.y);
  }
  return clip.width > 0 && clip.height > 0 ? shot(page, dir, 'login', clip) : shot(page, dir, 'login');
}

async function login(page) {
  await page.goto('/login');
  // 用 autocomplete 锚定输入框，避免 setup 上下文未写语言偏好时占位符被翻译成英文
  await page.locator('input[autocomplete="username"]').waitFor({ timeout: 30000 });
  await settle(page, 800);
  await page.locator('input[autocomplete="username"]').fill('admin');
  await page.locator('input[autocomplete="current-password"]').fill('admin');
  await page.locator('.login-card button[type="submit"]').click();
  await page.waitForURL('**/home', { timeout: 30000 });
  // 等“登录成功”提示消失，避免遮挡顶部区域
  await page.locator('.app-toast__item').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  await settle(page, 1500);
}

/** 登录后写入列偏好：localStorage 键含当前用户 id（cube.vuetify.columns.{uid}:/Admin/User） */
async function applyColumnPrefs(page) {
  const res = await page.request.get('/api/Admin/User?pageIndex=0&pageSize=1&Q=admin');
  const json = await res.json().catch(() => null);
  const rows = Array.isArray(json?.data) ? json.data : (json?.data?.rows ?? []);
  const uid = rows[0]?.id ?? 1;
  await page
    .evaluate(([key, prefs]) => {
      try {
        localStorage.setItem(key, JSON.stringify(prefs));
      } catch {
        /* 隐私模式忽略 */
      }
    }, [`cube.vuetify.columns.${uid}:/Admin/User`, COLUMN_PREFS])
    .catch(() => {});
}

/** 监控曲线每 5 秒追加一个点，等到至少两个点再截图，避免曲线空白 */
async function waitMonitor(page) {
  await page
    .waitForFunction(
      () => ((document.querySelector('.line-cpu')?.getAttribute('points') || '').trim().split(/\s+/).length >= 3),
      null,
      { timeout: 30000 },
    )
    .catch(() => {});
}

/** 通过接口准备一份干净的演示数据，返回新建行主键 */
async function seed(page) {
  const list = await page.request.get('/api/Admin/User?pageIndex=0&pageSize=100');
  if (list.ok()) {
    const json = await list.json();
    const rows = Array.isArray(json?.data) ? json.data : (json?.data?.rows ?? []);
    for (const row of rows) {
      const name = row?.name ?? row?.Name;
      // 清理历史截图遗留（shot_/demo_ 前缀），避免示例库旧数据进入截图
      if (row?.id != null && (/^(shot|demo)_/.test(name) || SEED_USERS.some((x) => x.Name === name))) {
        await page.request.delete(`/api/Admin/User/${row.id}`);
      }
    }
  }

  const ids = [];
  for (const row of SEED_USERS) {
    const res = await page.request.post('/api/Admin/User', { data: row });
    const json = await res.json().catch(() => null);
    const id = json?.data?.id ?? json?.data?.Id;
    if (id != null) ids.push(id);
  }
  log(`演示数据已写入：${ids.length} 名用户`);
  return ids;
}

/** 截图后按主键清理演示用户 */
async function cleanup(page, ids) {
  for (const id of ids) await page.request.delete(`/api/Admin/User/${id}`).catch(() => {});
  if (ids.length) log(`演示数据已清理：${ids.length} 名用户`);
}

/** 打开站点开关：AI 助手（截图后还原） */
async function enableAi(page) {
  const res = await page.request.get('/api/Admin/Cube');
  if (!res.ok()) return null;
  const json = await res.json().catch(() => null);
  const model = json?.data?.data ?? json?.data;
  if (!model || typeof model !== 'object') return null;
  const original = model.aiSwitch === true;
  if (!original) {
    model.aiSwitch = true;
    await page.request.put('/api/Admin/Cube', { data: model });
  }
  return { model, original };
}

async function restoreAi(page, state) {
  if (!state || state.original) return;
  await page.request.put('/api/Admin/Cube', { data: { ...state.model, aiSwitch: false } }).catch(() => {});
}

async function mockAi(page) {
  await page.route('**/Ai/AiChat', async (route) => {
    const events = [
      { type: 'tool_call_start', toolCallId: 't1', name: 'query_data' },
      { type: 'tool_call_done', toolCallId: 't1', name: 'query_data', result: '{"count":6}' },
      { type: 'content_delta', content: AI_ANSWER },
      { type: 'message_done' },
    ];
    await route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''),
    });
  });
}

/** 关键字过滤出演示用户，避免示例库中的其它测试账号进入截图 */
async function searchDemo(page) {
  const keyword = page.getByPlaceholder('请输入关键字').first();
  if (await keyword.isVisible().catch(() => false)) {
    await keyword.fill('demo');
    await page.getByRole('button', { name: '搜索', exact: true }).click();
    await page
      .waitForFunction(() => document.querySelectorAll('.v-data-table tbody tr').length >= 6, null, { timeout: 15000 })
      .catch(() => {});
    await page.waitForTimeout(800);
  }
}

/** 新增弹窗填入演示值（字段标签取后端 meta 显示名） */
async function fillDemoForm(page) {
  const dialog = page.locator('.form-dialog-card').last();
  const fields = [
    [/^(名称|Name)/, '陈小雨'],
    [/^(密码|Password)/, 'e2e12345'],
    [/^(昵称|Nickname)/, '陈小雨'],
    [/^(邮件|Mail)/, 'e2e@example.com'],
    [/^(手机|Mobile)/, '13800138000'],
    [/^(年龄|Age)/, '18'],
  ];
  for (const [label, value] of fields) {
    const input = dialog.getByLabel(label).first();
    if (await input.isVisible().catch(() => false)) await input.fill(value);
  }
}

async function capture(browser) {
  const lang = 'zh-CN';
  const dir = path.join(OUT_ROOT, lang);
  fs.mkdirSync(dir, { recursive: true });

  const context = await browser.newContext({ baseURL: BASE, viewport: DESKTOP, locale: lang, deviceScaleFactor: 1 });
  await context.addInitScript(([langKey, themeKey, language]) => {
    try {
      localStorage.setItem(langKey, language);
      if (!localStorage.getItem(themeKey)) localStorage.setItem(themeKey, 'light');
    } catch {
      /* 隐私模式忽略 */
    }
  }, [LANG_KEY, THEME_KEY, lang]);
  const page = await context.newPage();
  const shots = [];

  await page.goto('/login');
  await page.locator('.login-card').waitFor({ timeout: 30000 });
  await settle(page, 900);
  shots.push(await shotLogin(page, dir));

  await login(page);
  await applyColumnPrefs(page);
  await waitMonitor(page);
  await settle(page, 600);
  shots.push(await shot(page, dir, 'workbench'));

  await page.goto('/Admin/User');
  await page.locator('.v-data-table').waitFor({ timeout: 30000 });
  await settle(page, 700);
  await searchDemo(page);
  shots.push(await shot(page, dir, 'list'));

  await page.getByRole('button', { name: '新增', exact: true }).first().click();
  await page.locator('.form-dialog-card').waitFor({ timeout: 15000 });
  await settle(page, 500);
  await fillDemoForm(page);
  await settle(page, 600);
  shots.push(await shot(page, dir, 'form'));
  await page.getByRole('button', { name: '取消', exact: true }).last().click();
  await page.waitForTimeout(400);
  const leave = page.getByRole('button', { name: '继续离开', exact: true });
  if (await leave.first().isVisible().catch(() => false)) await leave.first().click();
  await page.waitForTimeout(400);

  await page.goto('/account/profile');
  await page.locator('.cube-card').first().waitFor({ timeout: 30000 });
  await settle(page, 900);
  shots.push(await shot(page, dir, 'user-center'));

  await mockAi(page);
  await page.goto('/Admin/User');
  await page.locator('.v-data-table').waitFor({ timeout: 30000 });
  await settle(page, 700);
  await searchDemo(page);
  await page.locator('.ai-fab').click();
  await page.locator('.ai-panel').waitFor({ timeout: 15000 });
  await page.locator('.ai-input textarea').fill('分析当前用户数据');
  await page.locator('.ai-send').click();
  await page.locator('.ai-assistant-msg .ai-bubble').last().getByText('用户数据概览').waitFor({ timeout: 15000 });
  await page.mouse.move(0, 0);
  await settle(page, 800);
  shots.push(await shot(page, dir, 'ai-assistant'));
  await page.locator('.ai-panel-header .ai-header-btn').last().click();
  await page.waitForTimeout(300);

  // 深色主题：写入本地偏好后重载（运行时切换在无头浏览器下偶发不重绘）
  await page.evaluate((key) => localStorage.setItem(key, 'dark'), THEME_KEY);
  await page.goto('/home');
  await waitMonitor(page);
  await page.mouse.move(0, 0);
  await settle(page, 700);
  shots.push(await shot(page, dir, 'dark'));
  await page.evaluate((key) => localStorage.setItem(key, 'light'), THEME_KEY);

  await context.close();

  const mobileContext = await browser.newContext({
    baseURL: BASE,
    viewport: MOBILE,
    locale: lang,
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
  });
  await mobileContext.addInitScript(([langKey, themeKey, language]) => {
    try {
      localStorage.setItem(langKey, language);
      localStorage.setItem(themeKey, 'light');
    } catch {
      /* 隐私模式忽略 */
    }
  }, [LANG_KEY, THEME_KEY, lang]);
  const mobilePage = await mobileContext.newPage();
  await login(mobilePage);
  await mobilePage.goto('/home');
  await settle(mobilePage, 900);
  shots.push(await shot(mobilePage, dir, 'mobile'));
  await mobileContext.close();

  return shots;
}

/** 英文目录复用中文截图（页面正文以中文为主） */
function copyToEnglish() {
  const zh = path.join(OUT_ROOT, 'zh-CN');
  const en = path.join(OUT_ROOT, 'en-US');
  fs.mkdirSync(en, { recursive: true });
  for (const file of fs.readdirSync(zh)) {
    if (!file.endsWith('.png')) continue;
    fs.copyFileSync(path.join(zh, file), path.join(en, file));
  }
  log('en-US 复用中文截图（页面正文以中文为主）');
}

(async () => {
  const browser = await chromium.launch();
  const all = [];
  let setupContext = null;
  let setupPage = null;
  let seededIds = [];
  let aiState = null;
  try {
    setupContext = await browser.newContext({ baseURL: BASE });
    await setupContext.addInitScript(([langKey, language]) => {
      try {
        localStorage.setItem(langKey, language);
      } catch {
        /* 隐私模式忽略 */
      }
    }, [LANG_KEY, 'zh-CN']);
    setupPage = await setupContext.newPage();
    await login(setupPage);
    aiState = await enableAi(setupPage);
    seededIds = await seed(setupPage);

    all.push(...(await capture(browser)));
    copyToEnglish();
  } finally {
    if (setupPage) {
      if (seededIds.length) await cleanup(setupPage, seededIds);
      await restoreAi(setupPage, aiState);
    }
    if (setupContext) await setupContext.close();
    await browser.close();
  }
  const total = all.reduce((sum, s) => sum + s.size, 0);
  log(`完成：${all.length} 张，合计 ${(total / 1024 / 1024).toFixed(2)} MB`);
})().catch((err) => {
  console.error('[shots] 失败：', err);
  process.exit(1);
});