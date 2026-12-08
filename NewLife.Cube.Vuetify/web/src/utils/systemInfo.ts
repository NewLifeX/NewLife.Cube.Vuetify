/**
 * 系统信息 / 服务器信息页的约定项（SPA-55n）。
 *
 * **系统信息/服务器信息页不再提供独立的「系统诊断」按钮**，诊断统一由 AI 助手承担；
 * SPA 服务器信息页也不提供内存回收与重启系统。
 *
 * 本文件是这条约定的"可测试表达"：把诊断入口从页面按钮里辨别出来，
 * 由单测扫描页面源码断言不存在，避免后续改动悄悄把按钮加回去。
 */

/** 独立诊断按钮的识别特征（AI 助手内部的诊断入口不算） */
const STANDALONE_DIAGNOSIS = /系统诊断|🩺\s*系统诊断|System diagnosis/i;

/** 服务器信息页禁止的操作 */
const SERVER_ACTIONS = /内存回收|回收内存|重启系统|重启服务器|RestartSystem|CollectMemory|GarbageCollect/i;

/**
 * 文本中是否出现独立「系统诊断」入口。
 *
 * @param source 页面源码或渲染文本
 * @returns 命中返回 true
 */
export function hasStandaloneDiagnosis(source: string): boolean {
  return STANDALONE_DIAGNOSIS.test(source ?? '');
}

/**
 * 文本中是否出现内存回收 / 重启系统。
 *
 * @param source 页面源码或渲染文本
 * @returns 命中返回 true
 */
export function hasServerMaintenanceAction(source: string): boolean {
  return SERVER_ACTIONS.test(source ?? '');
}
