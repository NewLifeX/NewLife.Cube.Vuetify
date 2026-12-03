/**
 * 全局轻提示：与 UI 框架解耦的消息队列，由 AppToast 统一渲染。
 */
import { reactive } from 'vue';

/** 提示类型 */
export type ToastType = 'success' | 'info' | 'warning' | 'error';

/** 单条提示 */
export interface ToastItem {
  id: number;
  type: ToastType;
  text: string;
}

/** 全局提示状态 */
export const toastState = reactive<{ items: ToastItem[] }>({ items: [] });

let seq = 0;

/**
 * 显示提示。
 *
 * @param text 文本
 * @param type 类型
 * @param timeout 自动关闭毫秒数，0 表示不自动关闭
 */
export function showToast(text: string, type: ToastType = 'info', timeout = 3200): void {
  const message = String(text ?? '').trim();
  if (!message) return;
  const item: ToastItem = { id: ++seq, type, text: message };
  toastState.items.push(item);
  if (timeout > 0 && typeof setTimeout === 'function') setTimeout(() => dismissToast(item.id), timeout);
}

/** 移除提示 */
export function dismissToast(id: number): void {
  const index = toastState.items.findIndex((item) => item.id === id);
  if (index >= 0) toastState.items.splice(index, 1);
}

export const toast = {
  success: (text: string) => showToast(text, 'success'),
  info: (text: string) => showToast(text, 'info'),
  warning: (text: string) => showToast(text, 'warning'),
  error: (text: string) => showToast(text, 'error'),
};
