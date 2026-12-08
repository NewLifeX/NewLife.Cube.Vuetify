/**
 * 租户成员管理（SPA-63r）的纯逻辑：归一化成员/角色行、翻页、保护规则。
 *
 * 与后端 `TenantUserController` 的约束对齐：
 * - `AddMember(tenantId, userId, roleIds)` / `ToggleMember(id, enable)` / `RemoveMember(id)`；
 * - 租户管理员（`Tenant.ManagerId`）不可停用/移除，本人不可移除；
 * - 停用/移除依赖成员关系编号（`Id`），接口不下发 Id 时不能当成功提交。
 */

/** 租户成员行 */
export interface TenantMemberRow {
  /** 成员关系编号（停用/移除必填） */
  id: number;
  /** 用户编号 */
  userId: number;
  /** 用户显示名 */
  userName: string;
  /** 角色名称 */
  roleNames: string;
  /** 是否启用 */
  enable: boolean;
  /** 加入时间 */
  joinedAt: string;
}

/** 角色选项 */
export interface TenantRoleOption {
  /** 角色编号 */
  id: number;
  /** 角色名称 */
  name: string;
}

/** 成员保护原因 */
export type MemberGuard = 'admin' | 'self' | null;

/** 取值兼容 camelCase / PascalCase */
function textOf(row: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = row[key];
    if (value !== undefined && value !== null && String(value) !== '') return String(value);
  }
  return '';
}

/** 数字取值，非法值归 0 */
function numberOf(row: Record<string, unknown>, ...keys: string[]): number {
  const value = Number(textOf(row, ...keys));
  return Number.isFinite(value) ? value : 0;
}

/** 布尔取值，兼容 `true` / `'true'` / `1` */
function boolOf(row: Record<string, unknown>, ...keys: string[]): boolean {
  const text = textOf(row, ...keys).toLowerCase();
  return text === 'true' || text === '1';
}

/**
 * 从入口 URL 读取租户编号，只认 `tenantId` / `TenantId`，非正整数返回 0。
 *
 * @param query 路由查询参数
 * @returns 租户编号；无效时为 0
 */
export function readTenantId(query: Record<string, unknown> | null | undefined): number {
  if (!query) return 0;
  const raw = query.tenantId ?? query.TenantId;
  const value = Array.isArray(raw) ? raw[0] : raw;
  const id = Number(value);
  return Number.isFinite(id) && id > 0 ? id : 0;
}

/**
 * 解包列表响应：兼容裸数组、`{ data: [...] }` 与 `{ data: { items } }`。
 *
 * @param payload 响应体
 * @returns 行数组
 */
export function readRecordList(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) return payload as Record<string, unknown>[];
  if (!payload || typeof payload !== 'object') return [];
  const data = (payload as { data?: unknown }).data;
  if (Array.isArray(data)) return data as Record<string, unknown>[];
  if (data && typeof data === 'object') {
    const items = (data as { items?: unknown }).items;
    if (Array.isArray(items)) return items as Record<string, unknown>[];
  }
  return [];
}

/**
 * 读取列表信封里的总条数。
 *
 * @param payload 响应体
 * @returns 总条数；无分页信息时返回 null
 */
export function readPageTotal(payload: unknown): number | null {
  if (!payload || typeof payload !== 'object') return null;
  const page = (payload as { page?: { totalCount?: number; total?: number } }).page;
  const total = page?.totalCount ?? page?.total;
  return typeof total === 'number' && Number.isFinite(total) && total >= 0 ? total : null;
}

/**
 * 是否继续翻页。
 *
 * @param loaded 已加载条数
 * @param pageCount 本页条数
 * @param pageSize 每页条数
 * @param total 总条数（未知时为 null）
 * @returns 本页已满且未取完时返回 true
 */
export function shouldLoadNextPage(loaded: number, pageCount: number, pageSize: number, total: number | null): boolean {
  if (pageCount < pageSize) return false;
  if (total === null) return false;
  return loaded < total;
}

/**
 * 解包单对象响应。
 *
 * @param payload 响应体
 * @returns 对象数据
 */
export function readRecord(payload: unknown): Record<string, unknown> {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return {};
  const data = (payload as { data?: unknown }).data;
  if (data && typeof data === 'object' && !Array.isArray(data)) return data as Record<string, unknown>;
  return payload as Record<string, unknown>;
}

/**
 * 成员行归一。展示名优先，没有名称时退回用户编号。
 *
 * @param row 列表行
 * @returns 成员行
 */
export function toMemberRow(row: Record<string, unknown>): TenantMemberRow {
  const userId = numberOf(row, 'userId', 'UserId');
  const userName = textOf(row, 'userName', 'UserName') || (userId ? `#${userId}` : '');
  return {
    id: numberOf(row, 'id', 'Id'),
    userId,
    userName,
    roleNames: textOf(row, 'roleNames', 'RoleNames', 'roleName', 'RoleName'),
    enable: boolOf(row, 'enable', 'Enable'),
    joinedAt: textOf(row, 'createTime', 'CreateTime', 'joinTime', 'JoinTime'),
  };
}

/**
 * 角色选项：按租户允许的角色过滤，租户未限制时保留全部。
 *
 * @param rows 角色列表行
 * @param roleIds 租户允许的角色编号（逗号串或数组）
 * @returns 可选角色
 */
export function filterTenantRoles(rows: Record<string, unknown>[], roleIds: unknown): TenantRoleOption[] {
  const list = Array.isArray(roleIds) ? roleIds : String(roleIds ?? '').split(/[,，]/);
  const allow = new Set(
    list
      .map((item) => Number(String(item).trim()))
      .filter((id) => Number.isFinite(id) && id > 0),
  );
  return rows
    .map((row) => ({ id: numberOf(row, 'id', 'Id'), name: textOf(row, 'name', 'Name') }))
    .filter((role) => role.id > 0 && (allow.size === 0 || allow.has(role.id)));
}

/**
 * 停用 / 移除必须带成员关系编号。
 *
 * @param row 成员行
 * @returns 编号有效时返回 true
 */
export function hasMemberId(row: { id: number } | null | undefined): boolean {
  return !!row && row.id > 0;
}

/**
 * 加载序号：后一次开始后，先发出的响应必须丢弃。
 *
 * @returns 序号控制器
 */
export function createRequestSerial(): { next(): number; isCurrent(token: number): boolean } {
  let current = 0;
  return {
    next(): number {
      current += 1;
      return current;
    },
    isCurrent(token: number): boolean {
      return token > 0 && token === current;
    },
  };
}

/**
 * 成员保护规则：租户管理员不可停用/移除，本人不可移除。
 *
 * @param memberUserId 成员用户编号
 * @param managerId 租户管理员用户编号（0 表示未知）
 * @param selfId 当前登录用户编号（0 表示未知）
 * @returns 保护原因；可操作时返回 null
 */
export function memberGuard(memberUserId: number, managerId: number, selfId: number): MemberGuard {
  if (managerId > 0 && memberUserId === managerId) return 'admin';
  if (selfId > 0 && memberUserId === selfId) return 'self';
  return null;
}
