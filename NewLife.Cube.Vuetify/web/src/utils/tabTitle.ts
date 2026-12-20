/**
 * 页签标题解析与旧会话标题刷新。
 *
 * 页签会从 sessionStorage 恢复，旧语言或旧内部路由名不能一直留在未激活的标签上。
 * 标题优先级与当前页一致：当前菜单链末级标题 → 路由声明标题 → 路径。
 */
import type { MenuItem, TabItem } from '@newlifex/cube';
import type { Router } from 'vue-router';
import { findMenuChain } from '@/utils/menu';
import { t } from '@/i18n';

/**
 * 解析某个路径的页签标题。
 *
 * @param menus 当前语言的菜单树
 * @param path 路由路径
 * @param routeTitle 路由声明的静态标题
 * @returns 用于页签的本地化标题
 */
export function resolveTabTitle(menus: MenuItem[], path: string, routeTitle = ''): string {
  const chain = findMenuChain(menus, path);
  const current = chain.length ? chain[chain.length - 1] : null;
  const fallback = routeTitle.trim() || path;
  return t(current ? current.displayName || current.name || fallback : fallback);
}

/**
 * 按当前菜单与路由重算全部已打开页签的标题。
 *
 * 无变化时返回原数组，调用方可据此避免无意义的持久化。
 *
 * @param tabs 已打开页签
 * @param menus 当前菜单树
 * @param router 路由实例，用于解析静态路由标题
 * @returns 更新后的页签数组；无变化时为原数组
 */
export function refreshTabTitles(tabs: TabItem[], menus: MenuItem[], router: Pick<Router, 'resolve'>): TabItem[] {
  let changed = false;
  const next = tabs.map((tab) => {
    const resolved = router.resolve(tab.fullPath || tab.path);
    const fallback = typeof resolved.meta?.title === 'string' ? resolved.meta.title : '';
    const title = resolveTabTitle(menus ?? [], tab.path || resolved.path, fallback);
    if (title === tab.title) return tab;
    changed = true;
    return { ...tab, title };
  });
  return changed ? next : tabs;
}
