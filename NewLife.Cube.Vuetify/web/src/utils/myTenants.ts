/**
 * 我的租户：成员关系归一化、切换请求与错误提取。
 *
 * 后端 GET /Auth/Tenants 只返回当前登录用户的成员关系，包含停用成员关系与停用租户；
 * POST /Auth/SwitchTenant 的 tenantId 是查询参数（0=管理后台，合法值，必须原样下发）。
 * 共享包 @newlifex/cube@0.2.0 没有读取列表的方法，且 user.switchTenant 把 tenantId 放进 JSON 体，
 * 与服务端的简单参数绑定不一致，因此请求由 tenantApi.ts 用本皮肤的专用静默请求客户端直接调用；
 * 本文件只放不依赖请求层的纯函数。
 */
import { ApiError } from '@newlifex/cube';
import { t } from '@/i18n';

/** 租户成员关系（字段对齐 /Auth/Tenants 的 items） */
export interface TenantMembership {
  /** 租户编号 */
  tenantId: number;
  /** 租户编码 */
  code?: string;
  /** 租户名称 */
  name?: string;
  /** 成员关系是否启用 */
  enable: boolean;
  /** 租户本身是否启用 */
  tenantEnable: boolean;
  /** 租户内角色名称 */
  roleNames?: string;
  /** 加入时间 */
  joinTime?: string;
  /** 是否当前租户 */
  isCurrent: boolean;
  /** 后端是否允许切换（租户启用，且系统管理员或成员启用） */
  canSwitch: boolean;
}

/** /Auth/Tenants 响应体 */
export interface TenantMembershipResult {
  /** 是否开启多租户 */
  enableTenant: boolean;
  /** 当前租户编号；0=管理后台 */
  currentTenantId: number;
  /** 是否系统管理员 */
  isSystemAdmin: boolean;
  /** 全部成员关系，含停用成员关系与停用租户 */
  items: TenantMembership[];
}

/** /Auth/Info 中与租户展示相关的字段 */
export interface TenantUserLike {
  tenantId?: number;
  tenantName?: string;
  tenantCode?: string;
}

/** 当前租户展示信息 */
export interface CurrentTenantView {
  /** 显示名称；管理后台为空，由调用方显示本地化文案 */
  name: string;
  /** 租户编码 */
  code: string;
  /** 是否位于管理后台 */
  isAdminConsole: boolean;
}

/** 读取对象字段，兼容后端 camelCase/PascalCase 序列化 */
function pick(source: Record<string, unknown>, name: string): unknown {
  if (name in source) return source[name];
  const key = Object.keys(source).find((item) => item.toLowerCase() === name.toLowerCase());
  return key ? source[key] : undefined;
}

function toNumber(value: unknown): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

/** 严格布尔：只接受 JSON 布尔值，其它一律视为缺失（响应无效） */
function strictBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

function strictInteger(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) ? value : undefined;
}

function toText(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined;
  const text = String(value);
  return text ? text : undefined;
}

/** 租户接口响应无效（空体、HTML、结构缺失或 data 不符合约定）：按失败处理，不当作空数据 */
export class TenantResponseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TenantResponseError';
  }
}

/**
 * 严格归一化单条成员关系；任何必需字段缺失或类型不符都返回 null。
 *
 * 租户编号必须是正整数，enable/tenantEnable/isCurrent/canSwitch 必须是布尔值。
 */
export function normalizeMembership(value: unknown): TenantMembership | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>;
  const tenantId = strictInteger(pick(item, 'tenantId'));
  const enable = strictBoolean(pick(item, 'enable'));
  const tenantEnable = strictBoolean(pick(item, 'tenantEnable'));
  const isCurrent = strictBoolean(pick(item, 'isCurrent'));
  const canSwitch = strictBoolean(pick(item, 'canSwitch'));
  if (tenantId === undefined || tenantId <= 0) return null;
  if (enable === undefined || tenantEnable === undefined || isCurrent === undefined || canSwitch === undefined) return null;
  return {
    tenantId,
    code: toText(pick(item, 'code')),
    name: toText(pick(item, 'name')),
    enable,
    tenantEnable,
    roleNames: toText(pick(item, 'roleNames')),
    joinTime: toText(pick(item, 'joinTime')),
    isCurrent,
    canSwitch,
  };
}

/**
 * 严格归一化 /Auth/Tenants 的 data。
 *
 * 必须同时具备 enableTenant、currentTenantId、isSystemAdmin 与 items 数组，且每条成员关系都有效；
 * 否则返回 null，由调用方按加载失败处理，不能显示成"暂无租户"或"未开启多租户"。
 * 全部成员关系原样保留，不做分页或截断。
 */
export function normalizeMembershipResult(value: unknown): TenantMembershipResult | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  const enableTenant = strictBoolean(pick(data, 'enableTenant'));
  const isSystemAdmin = strictBoolean(pick(data, 'isSystemAdmin'));
  const currentTenantId = strictInteger(pick(data, 'currentTenantId'));
  const rawItems = pick(data, 'items');
  if (enableTenant === undefined || isSystemAdmin === undefined || currentTenantId === undefined || currentTenantId < 0) return null;
  if (!Array.isArray(rawItems)) return null;
  const items: TenantMembership[] = [];
  for (const raw of rawItems) {
    const item = normalizeMembership(raw);
    if (!item) return null;
    items.push(item);
  }
  return { enableTenant, currentTenantId, isSystemAdmin, items };
}

/**
 * 切换响应是否成功：只有信封 code===0 且 data===true 才算。
 *
 * 204、HTTP 200 的 HTML、空体、data:false、code 非 0 都不算成功，调用方不得清除旧租户编码或刷新页面。
 */
export function isSwitchSuccess(body: unknown): boolean {
  if (!body || typeof body !== 'object') return false;
  const envelope = body as { code?: unknown; data?: unknown };
  return envelope.code === 0 && envelope.data === true;
}

/** 租户显示名：名称 → 编码 → #编号 */
export function membershipLabel(item: TenantMembership): string {
  return item.name || item.code || `#${item.tenantId}`;
}

/** 成员关系与租户本身都启用 */
export function isMembershipEnabled(item: TenantMembership): boolean {
  return item.enable && item.tenantEnable;
}

/** 是否当前租户：后端 isCurrent 优先，其次比较编号 */
export function isCurrentMembership(item: TenantMembership, currentTenantId = 0): boolean {
  return item.isCurrent || (currentTenantId > 0 && item.tenantId === currentTenantId);
}

/** 状态词条键：租户停用优先于成员关系停用 */
export function membershipStatusKey(item: TenantMembership): string {
  if (!item.tenantEnable) return '租户已停用';
  if (!item.enable) return '成员已停用';
  return '启用';
}

/** 停用原因词条键；启用时为空 */
export function membershipDisabledReasonKey(item: TenantMembership): string {
  if (!item.tenantEnable) return '租户已被停用，无法进入该租户';
  if (!item.enable) return '你在该租户的成员关系已被停用';
  return '';
}

/**
 * 是否显示切换按钮。
 *
 * 只信任后端下发的 canSwitch（系统管理员即使成员关系停用，只要租户启用也为 true），
 * 并排除当前租户；前端不自行放宽停用或非成员限制。
 */
export function canSwitchMembership(item: TenantMembership, currentTenantId = 0): boolean {
  return item.canSwitch && !isCurrentMembership(item, currentTenantId);
}

/** 顶栏切换器条目 */
export interface SwitcherOption {
  id: number;
  name?: string;
  code?: string;
}

/**
 * 顶栏租户切换器的条目。
 *
 * 来自 /Auth/Info：tenants 只含后端判定可切换的租户。系统管理员始终多一项"管理后台"（id=0，
 * 在租户内即为返回入口）。没有任何"当前租户以外"的目标时整个切换器隐藏：普通用户 tenants 为空或只有当前项，
 * 管理员在管理后台且 tenants 为空。
 */
export function buildSwitcherOptions(
  info: { enableTenant?: boolean; isSystemAdmin?: boolean; tenantId?: number; tenants?: ReadonlyArray<SwitcherOption> | null } | null | undefined,
): SwitcherOption[] {
  if (!info?.enableTenant) return [];
  const list: SwitcherOption[] = [...(info.tenants ?? [])];
  if (info.isSystemAdmin) list.unshift({ id: 0 });
  const current = Number(info.tenantId ?? 0);
  return list.some((item) => Number(item.id) !== current) ? list : [];
}

/** 系统管理员当前不在管理后台时，显示"返回管理后台"入口 */
export function canReturnToAdminConsole(result: TenantMembershipResult): boolean {
  return result.enableTenant && result.isSystemAdmin && result.currentTenantId !== 0;
}

/**
 * 解析当前租户。
 *
 * 系统管理员可进入本人不是成员的租户，此时 /Auth/Tenants 没有对应条目，
 * 必须回退 /Auth/Info 的 tenantName（其次 tenantCode），不能显示占位符。
 */
export function resolveCurrentTenant(result: TenantMembershipResult | null | undefined, user?: TenantUserLike | null): CurrentTenantView {
  const current = result ? result.currentTenantId : toNumber(user?.tenantId);
  if (current <= 0) return { name: '', code: '', isAdminConsole: true };
  const item = result?.items.find((row) => isCurrentMembership(row, current));
  if (item) return { name: membershipLabel(item), code: item.code ?? '', isAdminConsole: false };
  const userTenantMatches = !user?.tenantId || toNumber(user.tenantId) === current;
  const name = (userTenantMatches ? user?.tenantName || user?.tenantCode : '') || `#${current}`;
  return { name, code: userTenantMatches ? user?.tenantCode ?? '' : '', isAdminConsole: false };
}

/** 后端未填写的日期返回 0001-01-01，统一显示为占位符 */
export function formatJoinTime(value?: string | null): string {
  const text = String(value ?? '').trim();
  if (!text || text.startsWith('0001-01-01')) return '-';
  return text.replace('T', ' ').replace(/\.\d+$/, '');
}

/** 切换请求配置：tenantId 走查询参数、不带请求体，并清空会优先于 Cookie 的旧租户头 */
export function buildSwitchTenantRequest(tenantId: number) {
  if (!Number.isInteger(tenantId) || tenantId < 0) throw new RangeError(`Invalid tenantId: ${tenantId}`);
  return {
    url: '/Auth/SwitchTenant',
    method: 'post' as const,
    params: { tenantId },
    headers: { 'X-Tenant': '', 'X-Tenant-Id': '' },
  };
}

/** 是否未授权错误（HTTP 401 或业务码 401/4001）：由全局行为回登录页，页面不再叠加提示 */
export function isUnauthorizedError(error: unknown): boolean {
  if (error instanceof ApiError) return error.code === 401 || error.code === 4001;
  const status = (error as { response?: { status?: unknown } } | null)?.response?.status;
  return status === 401;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

interface HttpLikeError {
  message?: unknown;
  code?: unknown;
  request?: unknown;
  response?: { data?: unknown; message?: unknown };
}

/**
 * 提取面向用户的错误消息：业务错误（ApiError）、HTTP 400/403/5xx 的响应体 message、网络错误与兜底文案。
 *
 * @param error 原始异常
 * @param fallback 无法提取时的兜底文案
 */
export function tenantErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return text(error.message) || text((error.response as { message?: unknown } | undefined)?.message) || fallback;
  }
  if (error instanceof TenantResponseError) return text(error.message) || fallback;
  // 解析异常（如响应体为 null 时拦截器读取属性失败）的消息对用户没有意义
  if (error instanceof TypeError) return fallback;
  if (!error || typeof error !== 'object') return fallback;

  const err = error as HttpLikeError;
  const data = err.response?.data;
  const dataText = text(data);
  if (dataText && !dataText.startsWith('<')) return dataText;

  const body = data && typeof data === 'object' ? (data as Record<string, unknown>) : undefined;
  const bodyMessage = text(body?.message) || text(body?.description) || text(body?.detailsMessage);
  if (bodyMessage) return bodyMessage;

  if (!err.response && (err.code === 'ERR_NETWORK' || err.request !== undefined)) return t('网络连接已断开，请检查网络后重试');

  const own = text(err.message);
  if (own && !/^Request failed with status code \d+$/i.test(own) && !/^Network Error$/i.test(own)) return own;
  return fallback;
}
