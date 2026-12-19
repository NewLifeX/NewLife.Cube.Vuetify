/**
 * 用户导航（UserNav）纯逻辑层。
 *
 * 同一组件承载两类上下文，不依赖 Vue / Pinia / 网络，便于单测覆盖权限、
 * 目标编号、项集合、激活态与链接生成：
 * - 本人账户区：个人资料 / 账号安全 / 我的租户（多租户开启才显示）；
 * - 系统管理员查看指定用户：资料详情 / 关联账号 / 令牌 / OAuth 日志 / 操作日志 / 通知记录。
 */

/** 导航图标语义名，由视图层映射到具体图标。 */
export type UserNavIcon =
  | 'user'
  | 'detail'
  | 'lock'
  | 'building'
  | 'link'
  | 'key'
  | 'clock'
  | 'document'
  | 'bell';

/** 单个用户导航入口。 */
export interface UserNavItem {
  /** 稳定键 */
  key: string;
  /** 简体中文文案（同时作为 i18n 词条键） */
  label: string;
  /** 图标语义名 */
  icon: UserNavIcon;
  /** 路由路径 */
  path: string;
  /** 目标查询参数（已归一为字符串） */
  query: Record<string, string>;
  /** 是否为当前激活项 */
  active: boolean;
}

/** 用户导航上下文：本人账户或指定用户。 */
export interface UserNavModel {
  /** account=本人账户；user=指定用户上下文 */
  kind: 'account' | 'user';
  /** 指定用户编号；本人账户上下文为 0 */
  targetId: number;
  /** 导航项 */
  items: UserNavItem[];
}

/** 构建用户导航所需的最小输入。 */
export interface UserNavInput {
  /** 当前前端路由路径 */
  path: string;
  /** 当前路由查询参数 */
  query?: Record<string, unknown>;
  /** 当前路由参数（例如 /Detail/:id 的 id） */
  params?: Record<string, unknown>;
  /** 当前登录用户编号 */
  currentUserId?: number;
  /** 是否系统管理员（严格 true） */
  isSystemAdmin?: boolean;
  /** 是否开启多租户（严格 true） */
  enableTenant?: boolean;
}

type AccountKey = 'profile' | 'security' | 'tenants';

const ACCOUNT_ROUTES: Record<AccountKey, { path: string; label: string; icon: UserNavIcon }> = {
  profile: { path: '/account/profile', label: '个人资料', icon: 'user' },
  security: { path: '/account/security', label: '账号安全', icon: 'lock' },
  tenants: { path: '/account/tenants', label: '我的租户', icon: 'building' },
};

interface UserRouteDefinition {
  /** 导航项稳定键 */
  key: string;
  /** 简体中文文案 */
  label: string;
  /** 图标语义名 */
  icon: UserNavIcon;
  /** 路由路径（本皮肤沿用 Pascal 命名） */
  path: string;
  /** 除目标编号外的固定查询参数 */
  fixedQuery?: Record<string, string>;
}

/** 目标用户上下文的路由定义：资料详情 → 关联账号 → 令牌 → OAuth 日志 → 操作日志 → 通知记录。 */
const USER_ROUTES: UserRouteDefinition[] = [
  { key: 'basic', label: '资料详情', icon: 'detail', path: '/Admin/User/Detail' },
  { key: 'binds', label: '关联账号', icon: 'link', path: '/Admin/UserConnect' },
  { key: 'tokens', label: '令牌', icon: 'key', path: '/Admin/UserToken' },
  { key: 'oauth', label: 'OAuth 日志', icon: 'clock', path: '/Admin/OAuthLog' },
  { key: 'logs', label: '操作日志', icon: 'document', path: '/Admin/Log' },
  {
    key: 'notices',
    label: '通知记录',
    icon: 'bell',
    path: '/Admin/NotificationRecord',
    fixedQuery: { channel: 'InApp' },
  },
];

/** 归一化路径键：去查询串与首尾斜杠、逐段小写并去掉连字符/下划线。 */
function pathKey(path: string): string {
  return String(path ?? '')
    .split(/[?#]/)[0]
    .split('/')
    .filter(Boolean)
    .map((segment) => segment.toLowerCase().replace(/[-_]/g, ''))
    .join('/');
}

/** 取标量：数组只取第一个值。 */
function scalar(value: unknown): unknown {
  if (Array.isArray(value)) return value[0];
  return value;
}

/**
 * 解析正整数用户编号。
 *
 * 只接受十进制正整数字符串或安全范围内的正整数，拒绝 0、负数、小数、
 * 科学计数法、十六进制与夹带其他字符的值，避免把异常查询串带入请求或链接。
 */
export function parseUserId(value: unknown): number {
  const raw = scalar(value);
  if (typeof raw === 'number') {
    return Number.isSafeInteger(raw) && raw > 0 ? raw : 0;
  }
  if (typeof raw !== 'string') return 0;
  const text = raw.trim();
  if (!/^\d+$/.test(text)) return 0;
  const parsed = Number(text);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
}

/** 识别本人账户路径；不是账户页返回 null。 */
export function resolveAccountKey(path: string): AccountKey | null {
  const key = pathKey(path);
  if (key === 'account/profile') return 'profile';
  if (key === 'account/security') return 'security';
  if (key === 'account/tenants') return 'tenants';
  return null;
}

/**
 * 识别用户相关路径。
 *
 * 资料详情、编辑（含 :id 子路径）归为 basic；其余关联列表按路径归位。
 * 非用户相关路径返回 null。
 */
export function resolveUserRouteKey(path: string): string | null {
  const key = pathKey(path);
  if (!key) return null;
  if (key === 'admin/user/detail' || key.startsWith('admin/user/detail/')) return 'basic';
  if (key === 'admin/user/edit' || key.startsWith('admin/user/edit/')) return 'basic';
  if (key === 'admin/userconnect') return 'binds';
  if (key === 'admin/usertoken') return 'tokens';
  if (key === 'admin/oauthlog') return 'oauth';
  if (key === 'admin/log') return 'logs';
  if (key === 'admin/notificationrecord') return 'notices';
  return null;
}

/**
 * 从当前路由解析目标用户编号。
 *
 * 优先级：路径参数 id → 查询参数 userId → 查询参数 Id/id（仅资料详情、编辑等
 * 用户主对象页面）。关联列表页上出现的普通记录 id 不会被当成用户编号。
 */
export function resolveTargetUserId(input: Pick<UserNavInput, 'path' | 'query' | 'params'>): number {
  const fromParam = parseUserId(input.params?.id);
  if (fromParam) return fromParam;

  const fromUserId = parseUserId(input.query?.userId);
  if (fromUserId) return fromUserId;

  const key = pathKey(input.path);
  const isUserObjectPath =
    key === 'admin/user/detail' ||
    key.startsWith('admin/user/detail/') ||
    key === 'admin/user/edit' ||
    key.startsWith('admin/user/edit/');
  if (isUserObjectPath) {
    return parseUserId(input.query?.Id) || parseUserId(input.query?.id);
  }
  return 0;
}

/**
 * 用户上下文链接带到关联列表页的查询参数。
 *
 * 只允许这几个用户相关列表页消费 `userId`（通知记录额外带 `channel`），
 * 避免把其它页面的 URL 参数误当成搜索条件。目标编号必须是正整数。
 */
export function resolveUserListQuery(path: string, query: Record<string, unknown> | undefined): Record<string, string> {
  const key = pathKey(path);
  const allowed = ['admin/user', 'admin/userconnect', 'admin/usertoken', 'admin/oauthlog', 'admin/log', 'admin/notificationrecord'];
  if (!allowed.includes(key)) return {};

  const userId = parseUserId(query?.userId);
  if (!userId) return {};
  const out: Record<string, string> = { userId: String(userId) };
  if (key === 'admin/notificationrecord') {
    const channel = scalar(query?.channel);
    out.channel = channel === undefined || channel === null || String(channel).trim() === '' ? 'InApp' : String(channel).trim();
  }
  return out;
}

/**
 * 构建用户导航模型。
 *
 * 返回 null 表示当前页面不属于用户上下文，或当前用户无权生成目标用户上下文：
 * - 本人账户路径始终生成账户上下文（租户项遵循 enableTenant，已在租户页时保留）；
 * - 目标用户上下文仅对系统管理员或“目标即本人”开放；
 * - 查询参数里的他人编号对非系统管理员无效，isSystemAdmin 缺失按无权限处理。
 */
export function buildUserNavModel(input: UserNavInput): UserNavModel | null {
  const accountKey = resolveAccountKey(input.path);
  if (accountKey) {
    const showTenants = input.enableTenant === true || accountKey === 'tenants';
    const keys: AccountKey[] = showTenants ? ['profile', 'security', 'tenants'] : ['profile', 'security'];
    const items: UserNavItem[] = keys.map((key) => {
      const route = ACCOUNT_ROUTES[key];
      return {
        key,
        label: route.label,
        icon: route.icon,
        path: route.path,
        query: {},
        active: key === accountKey,
      };
    });
    return { kind: 'account', targetId: 0, items };
  }

  const activeKey = resolveUserRouteKey(input.path);
  if (!activeKey) return null;

  const targetId = resolveTargetUserId(input);
  if (!targetId) return null;

  const currentId = parseUserId(input.currentUserId);
  const allowed = input.isSystemAdmin === true || (currentId > 0 && targetId === currentId);
  if (!allowed) return null;

  const items: UserNavItem[] = USER_ROUTES.map((route) => ({
    key: route.key,
    label: route.label,
    icon: route.icon,
    path: route.path,
    query: {
      ...(route.fixedQuery ?? {}),
      [route.key === 'basic' ? 'Id' : 'userId']: String(targetId),
    },
    active: route.key === activeKey,
  }));
  return { kind: 'user', targetId, items };
}
