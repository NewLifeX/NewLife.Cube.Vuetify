/**
 * 通知实时流（F-03）。
 *
 * 顺序：
 * 1. `POST /Notify/StreamTicket` 取一次性票据（访问令牌只走 Authorization 头，绝不放进 URL）；
 * 2. `EventSource` 连接 `/Notify/Stream?ticket=…`，接收 `notification` 新消息与 `count` 未读数；
 * 3. 断线指数退避（1s/2s/4s… 上限 30s，最多 6 次）；
 * 4. 轮询 `/Notify/Count` 兜底始终开启，SSE 不可用时也不会漏掉未读数。
 *
 * 依赖全部注入，便于在单测中用假 EventSource 验证重连与轮询，不产生真实网络请求。
 */

/** 实时通道状态 */
export type NotifyStreamStatus = 'off' | 'connecting' | 'live' | 'polling';

/** 最小 EventSource 契约（浏览器 EventSource 的结构子集） */
export interface StreamSource {
  addEventListener(type: string, listener: (event: { data?: string }) => void): void;
  close(): void;
  onerror: ((event: unknown) => void) | null;
}

/** 依赖注入 */
export interface NotifyStreamDeps {
  /** 申请一次性票据；失败返回 null */
  requestTicket: () => Promise<string | null>;
  /** 拼接 SSE 地址 */
  buildUrl: (ticket: string, lastId: number) => string;
  /** 轮询未读数；失败返回 null */
  pollCount: () => Promise<number | null>;
  /** EventSource 工厂（默认使用浏览器实现） */
  createSource?: (url: string) => StreamSource;
  /** 定时器（测试注入） */
  timers?: {
    setTimeout: (handler: () => void, timeout: number) => unknown;
    clearTimeout: (handle: unknown) => void;
    setInterval: (handler: () => void, timeout: number) => unknown;
    clearInterval: (handle: unknown) => void;
  };
}

/** 回调 */
export interface NotifyStreamHandlers {
  onStatus?: (status: NotifyStreamStatus) => void;
  onCount?: (count: number) => void;
  onNotification?: (item: unknown) => void;
}

/** 最大重连次数 */
export const MAX_RETRY = 6;

/** 轮询间隔（毫秒） */
export const POLL_INTERVAL = 60_000;

/** 最大退避（毫秒） */
export const MAX_BACKOFF = 30_000;

/** 计算第 n 次重连的退避毫秒数（1s/2s/4s… 上限 30s） */
export function backoffDelay(retry: number): number {
  return Math.min(MAX_BACKOFF, 1000 * 2 ** Math.max(0, retry - 1));
}

/** 通知流控制器 */
export interface NotifyStreamController {
  /** 启动 */
  start: () => void;
  /** 停止并释放资源 */
  stop: () => void;
  /** 当前状态 */
  status: () => NotifyStreamStatus;
}

/**
 * 创建通知流控制器。
 *
 * @param deps 依赖（票据、地址、轮询、EventSource 工厂）
 * @param handlers 状态与数据回调
 * @returns 控制器
 */
export function createNotifyStream(
  deps: NotifyStreamDeps,
  handlers: NotifyStreamHandlers = {},
): NotifyStreamController {
  const timers = deps.timers ?? {
    setTimeout: (handler: () => void, timeout: number) => globalThis.setTimeout(handler, timeout),
    clearTimeout: (handle: unknown) => globalThis.clearTimeout(handle as number),
    setInterval: (handler: () => void, timeout: number) => globalThis.setInterval(handler, timeout),
    clearInterval: (handle: unknown) => globalThis.clearInterval(handle as number),
  };
  const createSource =
    deps.createSource ??
    ((url: string) => {
      if (typeof EventSource === 'undefined') throw new Error('EventSource unavailable');
      return new EventSource(url) as unknown as StreamSource;
    });

  let disposed = false;
  let source: StreamSource | null = null;
  let retry = 0;
  let lastId = 0;
  let retryTimer: unknown;
  let countTimer: unknown;
  let current: NotifyStreamStatus = 'off';

  const setStatus = (status: NotifyStreamStatus) => {
    if (current === status) return;
    current = status;
    handlers.onStatus?.(status);
  };

  const stopSource = () => {
    try {
      source?.close();
    } catch {
      /* ignore */
    }
    source = null;
  };

  const poll = async () => {
    try {
      const count = await deps.pollCount();
      if (!disposed && typeof count === 'number') handlers.onCount?.(count);
    } catch {
      /* 轮询失败静默，下一次继续 */
    }
  };

  const scheduleRetry = () => {
    retry += 1;
    if (retry > MAX_RETRY) {
      setStatus('polling');
      return;
    }
    retryTimer = timers.setTimeout(() => void connect(), backoffDelay(retry));
  };

  const connect = async () => {
    if (disposed) return;
    setStatus('connecting');
    try {
      const ticket = await deps.requestTicket();
      if (!ticket) throw new Error('no ticket');
      if (disposed) return;

      stopSource();
      const next = createSource(deps.buildUrl(ticket, lastId));
      source = next;
      next.addEventListener('open', () => {
        retry = 0;
        if (!disposed) setStatus('live');
      });
      next.addEventListener('notification', (event) => {
        if (disposed) return;
        try {
          const item = JSON.parse(String(event.data ?? 'null')) as { id?: number };
          if (item && typeof item.id === 'number' && item.id > lastId) lastId = item.id;
          handlers.onNotification?.(item);
        } catch {
          /* 非法消息体忽略 */
        }
      });
      next.addEventListener('count', (event) => {
        if (disposed) return;
        try {
          const data = JSON.parse(String(event.data ?? 'null')) as { count?: number };
          if (typeof data?.count === 'number') handlers.onCount?.(data.count);
        } catch {
          /* 忽略 */
        }
      });
      next.onerror = () => {
        if (disposed) return;
        stopSource();
        scheduleRetry();
      };
    } catch {
      if (!disposed) scheduleRetry();
    }
  };

  return {
    start() {
      if (disposed) return;
      void poll();
      countTimer = timers.setInterval(() => void poll(), POLL_INTERVAL);
      void connect();
    },
    stop() {
      disposed = true;
      stopSource();
      if (retryTimer !== undefined) timers.clearTimeout(retryTimer);
      if (countTimer !== undefined) timers.clearInterval(countTimer);
      retryTimer = undefined;
      countTimer = undefined;
      setStatus('off');
    },
    status() {
      return current;
    },
  };
}
