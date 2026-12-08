/**
 * mock E2E 的就绪探测：只用 Node http.get，不跟随重定向。
 *
 * webServer 只等 TCP 端口就绪；这里再确认 Vite 开发服务在基址 origin 上返回 2xx，任何 3xx 都视为失败。
 */
import http from 'node:http';

function probe(base: URL): Promise<number> {
  return new Promise((resolve, reject) => {
    const request = http.get({ hostname: base.hostname, port: base.port, path: '/', timeout: 5_000 }, (response) => {
      response.resume();
      resolve(response.statusCode ?? 0);
    });
    request.on('timeout', () => request.destroy(new Error('probe timeout')));
    request.on('error', reject);
  });
}

export default async function globalSetup() {
  const raw = process.env.E2E_MOCK_BASE_URL;
  if (!raw) throw new Error('E2E_MOCK_BASE_URL is required.');
  const base = new URL(raw);
  if (base.protocol !== 'http:' || (base.hostname !== '127.0.0.1' && base.hostname !== 'localhost')) {
    throw new Error(`Readiness probe refused a non-loopback target: ${raw}`);
  }

  const deadline = Date.now() + 60_000;
  let last = 'no response';
  while (Date.now() < deadline) {
    try {
      const status = await probe(base);
      if (status >= 300 && status < 400) throw new Error(`Readiness probe got a redirect (${status}); redirects are treated as failure.`);
      if (status >= 200 && status < 300) return;
      last = `HTTP ${status}`;
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('Readiness probe got a redirect')) throw error;
      last = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Mock dev server did not become ready: ${last}`);
}
