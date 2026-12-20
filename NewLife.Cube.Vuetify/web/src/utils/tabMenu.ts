/**
 * 页签右键菜单状态。
 *
 * 口径与最新 Vue 皮肤和 @newlifex/cube 的 getTabMenuState 一致：
 * 菜单始终作用于右键的目标标签，固定标签不可单独关闭，但仍可关闭其它或全部。
 * 当前公开测试版尚未包含该共享导出，先在本皮肤内保持同口径，待共享包发布后可无感切换。
 */
import type { TabItem } from '@newlifex/cube';

/** 页签右键菜单动作 */
export type TabMenuAction = 'refresh' | 'close' | 'closeOthers' | 'closeAll';

/** 页签右键菜单各项是否可用 */
export interface TabMenuState {
  /** 刷新始终可用 */
  refresh: boolean;
  /** 当前目标标签是否可关闭 */
  close: boolean;
  /** 是否存在其他可关闭的标签 */
  closeOthers: boolean;
  /** 是否存在可关闭的标签 */
  closeAll: boolean;
}

/**
 * 计算页签右键菜单各项是否可用。
 *
 * @param tabs 当前标签列表
 * @param id 右键目标标签 id
 * @returns 菜单各项可用状态；目标标签不存在时全部不可用
 */
export function getTabMenuState(tabs: TabItem[] | null | undefined, id: string): TabMenuState {
  const list = tabs ?? [];
  const target = list.find((item) => item.id === id);
  if (!target) return { refresh: false, close: false, closeOthers: false, closeAll: false };

  return {
    refresh: true,
    close: target.closable,
    closeOthers: list.some((item) => item.closable && item.id !== id),
    closeAll: list.some((item) => item.closable),
  };
}
