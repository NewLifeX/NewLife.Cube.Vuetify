/**
 * 角色权限树的纯逻辑（H-02）。
 *
 * 与后端 `Role.Permission` 字符串格式保持一致：`资源Id#权限位,资源Id#权限位`。
 * 快捷授权（只读/全部/无权限）作用于当前菜单及其所有子孙菜单。
 */

/** 权限树节点（对应 `/admin/Role/PermissionTree` 返回结构） */
export interface PermissionNode {
  id: number;
  name: string;
  displayName: string;
  /** 该菜单可用权限位 */
  flags?: Array<{ value: number; name: string }>;
  /** 当前角色已授权位 */
  granted?: number;
  children?: PermissionNode[];
}

/** 全部权限位（PermissionFlags.All = 0xFFFFFFFF） */
export const PERMISSION_ALL = 0xffffffff;

/** 快捷授权模式 */
export type QuickMode = 'readonly' | 'all' | 'none';

/** 在树中查找节点 */
export function findPermissionNode(nodes: PermissionNode[], id: number): PermissionNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.children?.length) {
      const hit = findPermissionNode(node.children, id);
      if (hit) return hit;
    }
  }
  return null;
}

/**
 * 收集指定菜单及其所有子孙菜单的 id（含自身）。
 *
 * @param nodes 权限树
 * @param id 目标菜单编号
 * @returns id 列表；菜单不存在时返回空数组
 */
export function collectSubtreeIds(nodes: PermissionNode[], id: number): number[] {
  const node = findPermissionNode(nodes, id);
  if (!node) return [];
  const ids: number[] = [];
  const walk = (item: PermissionNode) => {
    ids.push(item.id);
    item.children?.forEach(walk);
  };
  walk(node);
  return ids;
}

/**
 * 计算快捷授权的授予结果。
 *
 * @param nodes 权限树
 * @param id 目标菜单编号
 * @param mode 模式：readonly=仅查看(1)、all=全部权限位、none=无权限
 * @returns 菜单 id → 权限位；none 返回空对象（调用方删除即可）
 */
export function buildQuickGranted(
  nodes: PermissionNode[],
  id: number,
  mode: QuickMode,
): Record<number, number> {
  const ids = collectSubtreeIds(nodes, id);
  const out: Record<number, number> = {};
  for (const menuId of ids) {
    if (mode === 'readonly') out[menuId] = 1;
    else if (mode === 'all') out[menuId] = PERMISSION_ALL;
  }
  return out;
}

/**
 * 切换单个权限位。
 *
 * @param map 当前授权映射
 * @param id 菜单编号
 * @param flag 权限位
 * @returns 新映射
 */
export function togglePermission(map: Record<number, number>, id: number, flag: number): Record<number, number> {
  const current = map[id] ?? 0;
  const next = current & flag ? current & ~flag : current | flag;
  const copy = { ...map };
  if (next) copy[id] = next;
  else delete copy[id];
  return copy;
}

/**
 * 序列化为后端权限串。
 *
 * ⚠️ `PermissionFlags` 为 UInt32，后端 `RolePermissionHelper.Apply` 按 Int32 解析：
 * All(0xFFFFFFFF) 必须写成 `-1`（`flag | 0`），否则发送 "4294967295" 会溢出解析失败被跳过。
 *
 * @param map 菜单 id → 权限位
 * @returns `id#flag` 逗号串（按 id 升序）
 */
export function serializePermissions(map: Record<number, number>): string {
  return Object.entries(map)
    .filter(([, flag]) => !!flag)
    .map(([id, flag]) => `${id}#${flag | 0}`)
    .sort((a, b) => parseInt(a, 10) - parseInt(b, 10))
    .join(',');
}

/**
 * 权限位 → 是否有某位
 *
 * @param granted 已授权位
 * @param flag 目标位
 * @returns 命中返回 true
 */
export function hasFlag(granted: number | undefined, flag: number): boolean {
  return ((granted ?? 0) & flag) === flag;
}
