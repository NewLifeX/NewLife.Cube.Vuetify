/**
 * 租户成员页（/Admin/TenantUser）的路由租户作用域。
 *
 * 成员页只能从租户列表的「成员」入口进入，租户编号来自路由查询 `?tenantId={Id}`，
 * 不是普通搜索条件：它随列表、导出、详情与危险操作一起提交，且在换租户、离页后作废旧请求与旧确认。
 * 作用域只对成员页路径生效，普通实体页即使 URL 含 tenantId、表单含 TenantId 也保持原有行为。
 *
 * 前端保护只负责"发对参数、不串页面"，不替代服务端授权。
 */
import { t } from '@/i18n';

/** 租户成员页路径（对应主仓 TenantUserController） */
export const TENANT_USER_PATH = '/Admin/TenantUser';

/** 请求配置中与本作用域相关的字段 */
export interface ScopedRequestConfig {
  url?: string;
  params?: unknown;
  /** 显式绑定的作用域；异步操作启动时捕获，避免请求发出时被新租户覆盖 */
  pageScope?: PageRequestScope | null;
}

/** 页面请求作用域 */
export interface PageRequestScope {
  /** 实体页路径，如 /Admin/TenantUser */
  path: string;
  /** 路由租户编号；0 表示没有有效租户 */
  tenantId: number;
}

/**
 * 归一化页面路径：去掉协议/主机、/api 前缀、查询串与结尾斜杠。
 *
 * @param value 请求地址或页面路径
 * @returns 以 / 开头的路径；空输入返回空串
 */
export function normalizePagePath(value: unknown): string {
  let text = String(value ?? '').trim();
  if (!text) return '';
  if (/^(?:https?:)?\/\//i.test(text)) {
    try {
      text = new URL(text, 'http://cube.local').pathname;
    } catch {
      /* 非法绝对地址按原文继续归一化 */
    }
  } else {
    const cut = text.search(/[?#]/);
    if (cut >= 0) text = text.slice(0, cut);
  }
  if (!text.startsWith('/')) text = `/${text}`;
  text = text.replace(/^\/api(?=\/|$)/i, '');
  text = text.replace(/\/+$/, '');
  return text || '/';
}

/**
 * 是否租户成员页：忽略大小写与结尾斜杠。
 *
 * @param path 页面路径
 */
export function isTenantUserPath(path: unknown): boolean {
  return normalizePagePath(path).toLowerCase() === TENANT_USER_PATH.toLowerCase();
}

/**
 * 请求地址是否属于某个实体页（页面本身或其子路径，如 /meta、/{id}、/export）。
 *
 * @param url 请求地址
 * @param path 实体页路径
 */
export function isPageRequest(url: unknown, path: string): boolean {
  const target = normalizePagePath(path).toLowerCase();
  if (!target) return false;
  const actual = normalizePagePath(url).toLowerCase();
  return actual === target || actual.startsWith(`${target}/`);
}

/**
 * 归一化路由租户编号：只接受正整数。
 *
 * 数组只有在全部项指向同一租户时才有效；歧义、空值、0、负数、小数与非数字一律视为未提供。
 *
 * @param value 路由查询值
 * @returns 有效租户编号，或 0
 */
export function normalizeTenantId(value: unknown): number {
  if (Array.isArray(value)) {
    const ids = value.map((item) => normalizeTenantId(item));
    return ids.length > 0 && ids.every((id) => id > 0 && id === ids[0]) ? ids[0] : 0;
  }
  if (value === null || value === undefined) return 0;
  const text = String(value).trim();
  if (!/^\d+$/.test(text)) return 0;
  const id = Number(text);
  return Number.isSafeInteger(id) && id > 0 ? id : 0;
}

/** 是否租户参数键（服务端查询键大小写不敏感） */
export function isTenantParamName(name: string): boolean {
  return name.toLowerCase() === 'tenantid';
}

/**
 * 租户成员列表后端 Search 实际读取的业务参数（TenantUserController.Search）：
 * tenantId（由路由提供，不算业务条件）、userId、roleId、enable、dtStart、dtEnd、q。
 * 删除全部的"业务条件"只认这份白名单，其它字段（如部门）后端不识别，不能让删除全部放行。
 */
const MEMBER_SEARCH_KEYS = new Set(['userid', 'roleid', 'enable', 'dtstart', 'dtend', 'q']);

/**
 * 成员页是否至少有一个后端真正识别的业务条件（删除全部的门槛）。
 *
 * 白名单之外的任何键（TenantId 变体、分页、排序、部门等）都不算。
 *
 * @param params 查询参数
 */
export function hasMemberBusinessCondition(params: Record<string, unknown>): boolean {
  return Object.keys(params ?? {}).some((key) => MEMBER_SEARCH_KEYS.has(key.toLowerCase()));
}

/** 只保留后端 Search 识别的业务参数（不含租户）；删除全部据此发送，确认框所见即所删 */
export function pickMemberBusinessParams(params: Record<string, unknown> = {}): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(params ?? {})) {
    if (MEMBER_SEARCH_KEYS.has(key.toLowerCase())) result[key] = value;
  }
  return result;
}

/** 去掉所有大小写变体的 TenantId 参数 */
export function stripTenantParams(params: Record<string, unknown> = {}): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(params ?? {})) {
    if (!isTenantParamName(key)) result[key] = value;
  }
  return result;
}

/**
 * 成员页参数：先剔除 TenantId 的全部变体，再只写入唯一的路由 tenantId。
 *
 * @param params 原始参数
 * @param tenantId 路由租户编号；无效时不写入
 */
export function withMemberTenant(params: Record<string, unknown> = {}, tenantId = 0): Record<string, unknown> {
  const result = stripTenantParams(params);
  if (tenantId > 0) result.tenantId = tenantId;
  return result;
}

/** 在请求参数（对象或 URLSearchParams）上应用成员页租户规则 */
function mergeParams(params: unknown, tenantId: number): unknown {
  if (params instanceof URLSearchParams) {
    const next = new URLSearchParams();
    for (const [key, value] of params.entries()) {
      if (!isTenantParamName(key)) next.append(key, value);
    }
    if (tenantId > 0) next.set('tenantId', String(tenantId));
    return next;
  }
  if (params && typeof params === 'object' && !Array.isArray(params)) {
    return withMemberTenant(params as Record<string, unknown>, tenantId);
  }
  if (params === undefined || params === null) return tenantId > 0 ? { tenantId } : params;
  return params;
}

/** 去掉请求地址自带查询串里的 TenantId 变体，避免与 params 里的唯一路由租户重复 */
function stripTenantFromUrl(url: string): string {
  const mark = url.indexOf('?');
  if (mark < 0) return url;
  const hash = url.indexOf('#', mark);
  const query = url.slice(mark + 1, hash < 0 ? undefined : hash);
  const parts = query.split('&').filter((part) => part !== '');
  const kept = parts.filter((part) => {
    const raw = part.split('=')[0] ?? '';
    let key = raw;
    try {
      key = decodeURIComponent(raw.replace(/\+/g, ' '));
    } catch {
      /* 非法编码按原文比较 */
    }
    return !isTenantParamName(key);
  });
  if (kept.length === parts.length) return url;
  return url.slice(0, mark) + (kept.length ? `?${kept.join('&')}` : '') + (hash < 0 ? '' : url.slice(hash));
}

let activeScope: PageRequestScope | null = null;
let activeOwner: unknown = null;

/** 成员页请求携带的租户头与路由租户不一致：失败关闭，请求不会发出 */
export class TenantScopeConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TenantScopeConflictError';
  }
}

/** 返回某租户已知的标识（编号/编码/名称），用于核对 X-Tenant 头是否指向该租户 */
export type TenantIdentityLookup = (tenantId: number) => string[];

let identityLookup: TenantIdentityLookup | null = null;
let identityOwner: unknown = null;

/** 注册租户标识来源（来自 /Auth/Info）；owner 用于卸载时只清自己的注册 */
export function setTenantIdentityLookup(lookup: TenantIdentityLookup | null, owner: unknown = null): void {
  identityLookup = lookup;
  identityOwner = lookup ? owner : null;
}

/** 清除租户标识来源；传入 owner 时只清除该写入方的注册 */
export function clearTenantIdentityLookup(owner: unknown = null): void {
  if (owner !== null && identityOwner !== owner) return;
  identityLookup = null;
  identityOwner = null;
}

/** 读取请求头（不区分大小写；兼容 AxiosHeaders 与普通对象） */
function readHeader(headers: unknown, name: string): string {
  if (!headers || typeof headers !== 'object') return '';
  const source = typeof (headers as { toJSON?: unknown }).toJSON === 'function' ? (headers as { toJSON(): Record<string, unknown> }).toJSON() : (headers as Record<string, unknown>);
  for (const [key, value] of Object.entries(source)) {
    if (key.toLowerCase() === name.toLowerCase() && value !== undefined && value !== null) return String(value).trim();
  }
  return '';
}

/**
 * 检查请求将携带的租户头是否与路由租户一致。
 *
 * 后端租户解析优先级是 X-Tenant > X-Tenant-Id > 查询参数 > Cookie，头会盖过路由 tenantId；
 * 所以只要头里带了别的租户，就不能静默放行，也不能静默改头。
 * X-Tenant 需能证明指向路由租户（编号、或 /Auth/Info 里已知的编码/名称）；X-Tenant-Id 必须等于路由租户编号。
 *
 * @returns 冲突说明；一致或没有租户头时返回 null
 */
export function findTenantHeaderConflict(headers: unknown, tenantId: number): string | null {
  const tenantCode = readHeader(headers, 'X-Tenant');
  const tenantIdHeader = readHeader(headers, 'X-Tenant-Id');
  if (tenantCode) {
    const known = [String(tenantId), ...(identityLookup?.(tenantId) ?? [])].map((item) => item.trim().toLowerCase()).filter(Boolean);
    if (!known.includes(tenantCode.toLowerCase())) return tenantCode;
  }
  if (tenantIdHeader && Number(tenantIdHeader) !== tenantId) return tenantIdHeader;
  return null;
}

/**
 * 设置当前页面作用域（由动态页同步路由后写入）。
 *
 * @param scope 作用域；null 表示当前页面不在作用域内
 * @param owner 写入方标识，卸载时只清除自己写入的作用域，避免误清新页面刚设置的值
 */
export function setPageRequestScope(scope: PageRequestScope | null, owner: unknown = null): void {
  activeScope = scope ? { path: scope.path, tenantId: scope.tenantId } : null;
  activeOwner = owner;
}

/** 清除当前页面作用域；传入 owner 时只清除该写入方留下的作用域 */
export function clearPageRequestScope(owner: unknown = null): void {
  if (owner !== null && activeOwner !== owner) return;
  activeScope = null;
  activeOwner = null;
}

/** 当前页面作用域（测试与诊断用） */
export function getPageRequestScope(): PageRequestScope | null {
  return activeScope;
}

/**
 * 请求钩子：成员页作用域内自动写入唯一的路由 tenantId。
 *
 * 只匹配成员页路径本身及子路径；其他实体页与服务接口原样放行。
 * 显式 `pageScope`（异步操作启动时捕获）优先于全局作用域。
 *
 * @param config 请求配置
 * @returns 同一配置对象
 */
export function applyPageRequestScope<T extends ScopedRequestConfig>(config: T): T {
  const scope = config.pageScope === undefined ? activeScope : config.pageScope;
  if (!scope || !isTenantUserPath(scope.path)) return config;
  const url = String(config.url ?? '');
  if (!isPageRequest(url, scope.path)) return config;
  if (scope.tenantId > 0) {
    const conflict = findTenantHeaderConflict((config as { headers?: unknown }).headers, scope.tenantId);
    if (conflict !== null) {
      throw new TenantScopeConflictError(
        t('当前浏览器保存的租户（{current}）与成员页租户（{tenant}）不一致，已阻止所有请求；请先在“我的租户”切换到该租户，或返回管理后台后再从租户列表进入。', {
          current: conflict,
          tenant: scope.tenantId,
        }),
      );
    }
  }
  config.url = stripTenantFromUrl(url);
  config.params = mergeParams(config.params, scope.tenantId);
  return config;
}

/** 把作用域显式绑定到请求配置 */
export function scopeRequestConfig<T extends object>(config: T, scope: PageRequestScope | null): T & { pageScope: PageRequestScope | null } {
  return { ...config, pageScope: scope };
}

/** 作用域快照：代数用于识别旧请求与旧确认 */
export interface PageScopeSnapshot extends PageRequestScope {
  /** 每次页面路径或成员页租户变化都会推进 */
  epoch: number;
}

/**
 * 页面作用域守卫。
 *
 * 路径变化，或成员页路由租户变化时推进代数；普通实体页的 URL tenantId 不参与，
 * 因此不会让其筛选重置或在途请求作废。快照同时比较代数、路径与租户，A→B→A 后旧快照仍然失效。
 */
export class PageScopeGuard {
  #epoch = 0;
  #path = '';
  #tenantId = 0;

  /** 当前作用域代数 */
  get epoch(): number {
    return this.#epoch;
  }

  /** 当前页面路径（小写归一） */
  get path(): string {
    return this.#path;
  }

  /** 当前成员页租户编号；非成员页恒为 0 */
  get tenantId(): number {
    return this.#tenantId;
  }

  /** 当前是否成员页 */
  get isMember(): boolean {
    return isTenantUserPath(this.#path);
  }

  /**
   * 同步路由状态。
   *
   * @param path 实体页路径
   * @param rawTenantId 路由查询里的 tenantId
   * @returns 作用域是否发生变化
   */
  sync(path: string, rawTenantId: unknown): boolean {
    const next = normalizePagePath(path).toLowerCase();
    const tenantId = isTenantUserPath(next) ? normalizeTenantId(rawTenantId) : 0;
    if (next === this.#path && tenantId === this.#tenantId) return false;
    this.#path = next;
    this.#tenantId = tenantId;
    this.#epoch += 1;
    return true;
  }

  /** 离页时作废全部在途操作 */
  invalidate(): void {
    this.#epoch += 1;
    this.#path = '';
    this.#tenantId = 0;
  }

  /** 生成当前快照 */
  snapshot(): PageScopeSnapshot {
    return { epoch: this.#epoch, path: this.#path, tenantId: this.#tenantId };
  }

  /** 快照是否仍是当前作用域 */
  isCurrent(snapshot?: PageScopeSnapshot | null): boolean {
    return !!snapshot && snapshot.epoch === this.#epoch && snapshot.path === this.#path && snapshot.tenantId === this.#tenantId;
  }

  /** 当前作用域对应的请求作用域；不在页面内时返回 null */
  requestScope(): PageRequestScope | null {
    return this.#path ? { path: this.#path, tenantId: this.#tenantId } : null;
  }
}
