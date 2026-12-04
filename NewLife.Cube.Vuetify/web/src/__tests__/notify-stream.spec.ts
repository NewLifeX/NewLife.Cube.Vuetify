import { describe, expect, it, vi } from 'vitest';
import { backoffDelay, createNotifyStream, MAX_BACKOFF, type StreamSource } from '@/utils/notifyStream';

function createFakeTimers() {
  let seq = 0;
  const timeouts = new Map<number, () => void>();
  const intervals = new Map<number, () => void>();
  return {
    setTimeout: (handler: () => void) => {
      const id = ++seq;
      timeouts.set(id, handler);
      return id;
    },
    clearTimeout: (handle: unknown) => {
      timeouts.delete(Number(handle));
    },
    setInterval: (handler: () => void) => {
      const id = ++seq;
      intervals.set(id, handler);
      return id;
    },
    clearInterval: (handle: unknown) => {
      intervals.delete(Number(handle));
    },
    runTimeouts: () => {
      const pending = Array.from(timeouts.values());
      timeouts.clear();
      for (const handler of pending) handler();
    },
    pendingTimeouts: () => timeouts.size,
    pendingIntervals: () => intervals.size,
  };
}

function createFakeSource() {
  const listeners = new Map<string, (event: { data?: string }) => void>();
  const source: StreamSource & { emit: (type: string, data?: string) => void; closed: boolean } = {
    addEventListener: (type, listener) => listeners.set(type, listener),
    close: () => {
      source.closed = true;
    },
    onerror: null,
    closed: false,
    emit: (type, data) => listeners.get(type)?.({ data }),
  };
  return source;
}

describe('通知实时流（F-03）', () => {
  it('指数退避上限 30s', () => {
    expect(backoffDelay(1)).toBe(1000);
    expect(backoffDelay(2)).toBe(2000);
    expect(backoffDelay(4)).toBe(8000);
    expect(backoffDelay(10)).toBe(MAX_BACKOFF);
  });

  it('取票据后连接 SSE，open 后状态为 live，count 事件回调未读数', async () => {
    const timers = createFakeTimers();
    const source = createFakeSource();
    const statuses: string[] = [];
    const counts: number[] = [];

    const stream = createNotifyStream(
      {
        requestTicket: async () => 'ticket-1',
        buildUrl: (ticket, lastId) => `/Notify/Stream?ticket=${ticket}&lastId=${lastId}`,
        pollCount: async () => 0,
        createSource: () => source,
        timers,
      },
      { onStatus: (status) => statuses.push(status), onCount: (count) => counts.push(count) },
    );

    stream.start();
    // ticket 异步返回后再等一轮微任务
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(statuses).toContain('connecting');

    source.emit('open');
    expect(stream.status()).toBe('live');

    source.emit('count', JSON.stringify({ count: 7 }));
    expect(counts).toContain(7);

    stream.stop();
    expect(stream.status()).toBe('off');
    expect(source.closed).toBe(true);
    expect(timers.pendingIntervals()).toBe(0);
  });

  it('票据失败按退避重试，超过上限后只保留轮询', async () => {
    const timers = createFakeTimers();
    const statuses: string[] = [];
    let attempts = 0;

    const stream = createNotifyStream(
      {
        requestTicket: async () => {
          attempts += 1;
          return null;
        },
        buildUrl: () => '/Notify/Stream',
        pollCount: async () => 1,
        createSource: () => createFakeSource(),
        timers,
      },
      { onStatus: (status) => statuses.push(status) },
    );

    stream.start();
    for (let index = 0; index < 8; index++) {
      await Promise.resolve();
      await Promise.resolve();
      timers.runTimeouts();
    }
    await Promise.resolve();
    expect(attempts).toBeGreaterThan(1);
    expect(statuses).toContain('polling');
    stream.stop();
  });

  it('SSE 报错触发重连', async () => {
    const timers = createFakeTimers();
    const first = createFakeSource();
    const statuses: string[] = [];
    let created = 0;

    const stream = createNotifyStream(
      {
        requestTicket: async () => 't',
        buildUrl: () => '/Notify/Stream',
        pollCount: async () => 0,
        createSource: () => {
          created += 1;
          return created === 1 ? first : createFakeSource();
        },
        timers,
      },
      { onStatus: (status) => statuses.push(status) },
    );

    stream.start();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    first.onerror?.({});
    expect(timers.pendingTimeouts()).toBe(1);
    timers.runTimeouts();
    await Promise.resolve();
    await Promise.resolve();
    expect(created).toBe(2);
    stream.stop();
    vi.clearAllTimers();
  });
});
