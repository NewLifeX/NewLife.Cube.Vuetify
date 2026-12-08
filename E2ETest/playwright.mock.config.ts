import { defineConfig } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/**
 * Vuetify 皮肤 mock E2E 配置。
 *
 * 只运行 tests-mock 下的全接口 mock 用例，只启动皮肤自带的 Vite 开发服务，绝不启动真实 .NET 后端。
 *
 * - E2E_MOCK_BASE_URL 必须是纯 origin：http://localhost:端口 或 http://127.0.0.1:端口（无路径、查询、片段、凭据），
 *   且 new URL(x).origin 与去掉末尾单个 / 后的输入完全相等；端口由调用方随机分配。
 * - 输出目录：每次加载配置都用 mkdtemp 在系统临时目录下创建全新目录，不读取任何环境变量，也不允许 --output，
 *   因此不会清理任何已有目录。worker 进程重载配置时各自创建的目录会残留，属可接受。
 * - 就绪探测：webServer 只等端口；HTTP 探测在 mock-global-setup.ts 用 Node http.get 完成，不跟随重定向，3xx 视为失败。
 *   浏览器侧每个用例的 page.route 都拒绝 origin 不等于基址 origin 的请求并记录（见 tests-mock/mock-helpers.ts）。
 *   由重定向第二跳产生、无法被 route 拦截的请求，依赖前提"该回环端口上只有本测试启动的 Vite 服务"，不再追加其他防护。
 */
if (process.argv.some((arg) => arg === '--output' || arg.startsWith('--output='))) {
  throw new Error('--output is not allowed: the mock config always writes to a fresh temp directory.');
}

const rawBaseURL = process.env.E2E_MOCK_BASE_URL;
if (!rawBaseURL) {
  throw new Error('E2E_MOCK_BASE_URL is required; the mock config never starts the real .NET backend.');
}

let mockURL: URL;
try {
  mockURL = new URL(rawBaseURL);
} catch {
  throw new Error(`E2E_MOCK_BASE_URL is not a valid URL: ${rawBaseURL}`);
}
if (mockURL.protocol !== 'http:') {
  throw new Error(`E2E_MOCK_BASE_URL must use http:, got ${mockURL.protocol}`);
}
if (mockURL.hostname !== 'localhost' && mockURL.hostname !== '127.0.0.1') {
  throw new Error(`E2E_MOCK_BASE_URL must target localhost or 127.0.0.1, got ${mockURL.hostname}`);
}
const port = Number(mockURL.port);
if (!Number.isInteger(port) || port <= 0) {
  throw new Error('E2E_MOCK_BASE_URL must include an explicit port.');
}
if (mockURL.pathname !== '/' || mockURL.search || mockURL.hash || mockURL.username || mockURL.password || mockURL.origin !== rawBaseURL.replace(/\/$/, '')) {
  throw new Error(`E2E_MOCK_BASE_URL must be a plain origin such as http://127.0.0.1:5173, got ${rawBaseURL}`);
}

const baseURL = mockURL.origin;
const web = resolve(import.meta.dirname, '../NewLife.Cube.Vuetify/web');
const outputDir = mkdtempSync(join(tmpdir(), 'pw-vuetify-'));

export default defineConfig({
  testDir: './tests-mock',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  outputDir,
  globalSetup: './mock-global-setup.ts',
  use: {
    baseURL,
    locale: 'zh-CN',
    viewport: { width: 1440, height: 900 },
    trace: 'off',
  },
  webServer: {
    command: `node "${join(web, 'node_modules/vite/bin/vite.js')}" --config "${join(web, 'vite.mock-e2e.config.ts')}" --port ${port} --strictPort`,
    // 只等端口就绪；就绪后的 HTTP 探测由 globalSetup 用 Node http.get 完成，3xx 视为失败
    port,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { MOCK_E2E_PORT: String(port) },
  },
});