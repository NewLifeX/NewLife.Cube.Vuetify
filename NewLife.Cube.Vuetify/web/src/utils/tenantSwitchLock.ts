/**
 * 租户切换互斥锁：顶栏切换器与我的租户页共用。
 *
 * 切换进行中禁用所有入口并拒绝重复调用。成功后页面会整页刷新，锁保持到刷新完成；
 * 失败时释放，允许重试。
 */
import { ref } from 'vue';

/** 是否正在切换（响应式，供各入口禁用按钮） */
export const tenantSwitching = ref(false);

/** 已有切换在进行，重复调用被拒绝（调用方应静默忽略，不提示） */
export class TenantSwitchBusyError extends Error {
  constructor() {
    super('A tenant switch is already in progress');
    this.name = 'TenantSwitchBusyError';
  }
}

/**
 * 在互斥锁内执行切换。
 *
 * @param task 切换任务；返回即视为成功，锁保持（调用方随后整页刷新）
 * @throws TenantSwitchBusyError 已有切换在进行
 */
export async function runTenantSwitch<T>(task: () => Promise<T>): Promise<T> {
  if (tenantSwitching.value) throw new TenantSwitchBusyError();
  tenantSwitching.value = true;
  try {
    return await task();
  } catch (error) {
    tenantSwitching.value = false;
    throw error;
  }
}

/** 释放锁（仅测试与整页刷新被阻止时使用） */
export function resetTenantSwitchLock(): void {
  tenantSwitching.value = false;
}
