/**
 * 图标映射：后端菜单/字段保存的是 FontAwesome 等图标名，
 * 皮肤内统一映射到 Material Design Icons 名称；无法识别时回退通用图标。
 */
import { resolveMenuIcon } from '@/utils/menu';

/** 图标选择器候选（名称即保存值） */
export const ICON_OPTIONS: string[] = [
  'mdi-home',
  'mdi-view-dashboard',
  'mdi-apps',
  'mdi-account',
  'mdi-account-group',
  'mdi-cog',
  'mdi-format-list-bulleted',
  'mdi-table',
  'mdi-file',
  'mdi-folder',
  'mdi-chart-bar',
  'mdi-chart-line',
  'mdi-calendar',
  'mdi-clock-outline',
  'mdi-book',
  'mdi-shield-check',
  'mdi-lock',
  'mdi-earth',
  'mdi-sitemap',
  'mdi-database',
  'mdi-email',
  'mdi-bell',
];

/**
 * 解析图标名对应的 MDI 名称。
 *
 * @param name 保存的图标名（mdi-* 或 fa-*）
 * @returns mdi-* 图标名；未识别返回通用图标
 */
export function resolveIconName(name?: string | null): string {
  return resolveMenuIcon(name ?? '');
}

/** 候选图标列表（用于图标选择器） */
export function iconOptions(): string[] {
  return ICON_OPTIONS;
}
