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

/**
 * 权限树响应（SPA-49r）。
 *
 * `restricted=true` 表示当前操作者是受限角色（租户管理员）：只能改动自己拥有的权限位，
 * 其余位只读，界面需给出说明。
 */
export interface PermissionTreeResult {
  /** 菜单树 */
  tree: PermissionNode[];
  /** 是否受限（只能授予自己拥有的权限） */
  restricted: boolean;
  /** 受限时可授予的权限位（未下发时回退 {@link PermissionFlags.OWNED_MASK}） */
  grantedFlags: number;
}

/** 全部权限位（PermissionFlags.All = 0xFFFFFFFF） */
export const PERMISSION_ALL = 0xffffffff;

/** 无符号 32 位语义：位运算结果为负数时还原成 UInt32（后端 All = 4294967295） */
function toUInt32(value: number): number {
  return value >>> 0;
}

/**
 * 受限角色（租户管理员）能授予的权限位掩码。
 *
 * 与后端 `PermissionFlags.Owned` 同值（除「全部权限」以外的全部位）。
 */
export const PERMISSION_OWNED_MASK = 0x0fffffff;

/** 权限树响应解析结果 */
export function parsePermissionTree(body: unknown): PermissionTreeResult {
  const data = (body as { data?: unknown } | null | undefined)?.data ?? body;
  const record = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  const treeRaw = record.tree ?? record.Tree;
  const tree = Array.isArray(treeRaw) ? (treeRaw as PermissionNode[]) : [];
  const restricted = record.restricted === true || record.Restricted === true;
  const flagsRaw = Number(record.grantedFlags ?? record.GrantedFlags ?? 0);
  const grantedFlags = Number.isFinite(flagsRaw) && flagsRaw > 0 ? flagsRaw >>> 0 : PERMISSION_OWNED_MASK;
  return { tree, restricted, grantedFlags };
}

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
 * @param mask 可授予位掩码（受限角色只能授予自己拥有的位）；缺省为全部位
 * @returns 菜单 id → 权限位；none 返回空对象（调用方删除即可）
 */
export function buildQuickGranted(
  nodes: PermissionNode[],
  id: number,
  mode: QuickMode,
  mask: number = PERMISSION_ALL,
): Record<number, number> {
  const ids = collectSubtreeIds(nodes, id);
  const out: Record<number, number> = {};
  const allowed = mode === 'all' ? toUInt32(PERMISSION_ALL & mask) : 0;
  for (const menuId of ids) {
    if (mode === 'readonly') out[menuId] = 1;
    else if (mode === 'all') out[menuId] = allowed;
  }
  return out;
}

/**
 * 全局批量授权：整棵树一次性「全部权限」「只读权限」「清空权限」（SPA-49r）。
 *
 * 与逐菜单快捷操作的区别：这里是工具栏上的整菜单批量操作，作用于所有菜单；
 * 受限模式下「全部权限」只给 `mask` 内的位（自己拥有的权限），查看位永远可给。
 *
 * @param nodes 权限树
 * @param mode 模式
 * @param options 选项
 * @returns 新的授权映射（none 返回空对象）
 */
export function buildBulkGranted(
  nodes: PermissionNode[],
  mode: QuickMode,
  options: { restricted?: boolean; mask?: number } = {},
): Record<number, number> {
  const restricted = options.restricted === true;
  const mask = options.mask ?? PERMISSION_OWNED_MASK;
  if (mode === 'none') return {};

  const out: Record<number, number> = {};
  const walk = (list: PermissionNode[]) => {
    for (const node of list) {
      // 叶子菜单才有权限位；分组节点即使被写入也不影响展示，保持干净
      if (!node.children?.length) {
        if (mode === 'readonly') out[node.id] = 1;
        else out[node.id] = restricted ? toUInt32(PERMISSION_ALL & mask) : PERMISSION_ALL;
      }
      if (node.children?.length) walk(node.children);
    }
  };
  walk(nodes);
  return out;
}

/**
 * 权限位是否可编辑：受限角色只能改动自己拥有的位。
 *
 * 分组节点（无权限位）不参与判断。
 *
 * @param flag 权限位
 * @param restricted 是否受限
 * @param mask 可授予位掩码
 * @returns 可编辑返回 true
 */
export function isFlagEditable(flag: number, restricted = false, mask = PERMISSION_OWNED_MASK): boolean {
  if (!restricted) return true;
  return ((flag | 0) & mask) === flag;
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
