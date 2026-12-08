import type { Route } from '@playwright/test';

/** 返回 JSON 响应 */
export function json(route: Route, body: unknown, status = 200, headers: Record<string, string> = {}) {
  return route.fulfill({ status, contentType: 'application/json', headers, body: JSON.stringify(body) });
}

/** 基址 origin：配置已保证它是纯 origin，用例里的 route 只放行同 origin 的请求 */
export const baseOrigin = new URL(process.env.E2E_MOCK_BASE_URL || 'http://127.0.0.1').origin;

/** 受控放行：用于构造"请求已发出但响应尚未返回"的时序，不依赖固定延时 */
export interface Gate {
  /** 请求到达 mock 时 resolve */
  arrived: Promise<void>;
  /** 响应是否已放行 */
  readonly released: boolean;
  /** mock 端调用：标记到达并等待放行 */
  hold(): Promise<void>;
  /** 测试端调用：放行响应 */
  release(): void;
}

export function createGate(): Gate {
  let markArrived!: () => void;
  let open!: () => void;
  let released = false;
  const arrived = new Promise<void>((resolve) => (markArrived = resolve));
  const opened = new Promise<void>((resolve) => (open = resolve));
  return {
    arrived,
    get released() {
      return released;
    },
    async hold() {
      markArrived();
      await opened;
    },
    release() {
      released = true;
      open();
    },
  };
}

/** 读取 Cookie 头里的某个 Cookie 值 */
export function cookieValue(cookieHeader: string | undefined, name: string): string {
  if (!cookieHeader) return '';
  for (const part of cookieHeader.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return '';
}
