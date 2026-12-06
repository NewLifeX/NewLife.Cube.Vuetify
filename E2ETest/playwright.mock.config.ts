import { defineConfig } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const port = Number(process.env.MOCK_E2E_PORT) || 53900;
const web = resolve(import.meta.dirname, '../NewLife.Cube.Vuetify/web');
const outputDir = join(tmpdir(), `cube-vuetify-mock-playwright-${process.pid}`);

export default defineConfig({
  testDir: './tests-mock',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  outputDir,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    locale: 'zh-CN',
    viewport: { width: 1440, height: 900 },
    trace: 'off',
  },
  webServer: {
    command: `node "${join(web, 'node_modules/vite/bin/vite.js')}" --config "${join(web, 'vite.mock-e2e.config.ts')}" --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { MOCK_E2E_PORT: String(port) },
  },
});