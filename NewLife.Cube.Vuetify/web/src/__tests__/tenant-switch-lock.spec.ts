import { afterEach, describe, expect, it } from 'vitest';
import { resetTenantSwitchLock, runTenantSwitch, tenantSwitching, TenantSwitchBusyError } from '@/utils/tenantSwitchLock';

afterEach(() => resetTenantSwitchLock());

/** 可控的挂起任务：用于在切换进行中验证互斥，不依赖固定延时 */
function controlled<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('租户切换互斥锁', () => {
  it('切换进行中拒绝重复调用，且不会再执行第二个任务', async () => {
    const first = controlled<string>();
    let started = 0;
    const running = runTenantSwitch(() => {
      started++;
      return first.promise;
    });
    expect(tenantSwitching.value).toBe(true);

    await expect(runTenantSwitch(async () => started++)).rejects.toBeInstanceOf(TenantSwitchBusyError);
    expect(started).toBe(1);

    first.resolve('ok');
    await expect(running).resolves.toBe('ok');
  });

  it('成功后锁保持（随后整页刷新），重复调用仍被拒绝', async () => {
    await runTenantSwitch(async () => undefined);
    expect(tenantSwitching.value).toBe(true);
    await expect(runTenantSwitch(async () => undefined)).rejects.toBeInstanceOf(TenantSwitchBusyError);
  });

  it('失败后释放锁，可以重试', async () => {
    const failure = new Error('boom');
    await expect(runTenantSwitch(async () => Promise.reject(failure))).rejects.toBe(failure);
    expect(tenantSwitching.value).toBe(false);
    await expect(runTenantSwitch(async () => 'again')).resolves.toBe('again');
  });

  it('同步抛错的任务同样释放锁', async () => {
    await expect(
      runTenantSwitch(() => {
        throw new Error('sync');
      }),
    ).rejects.toThrow('sync');
    expect(tenantSwitching.value).toBe(false);
  });
});
