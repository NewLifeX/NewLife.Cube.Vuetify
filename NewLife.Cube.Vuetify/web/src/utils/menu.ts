/**
 * 菜单工具：扁平化、可见性过滤、模糊搜索（名称 + 拼音全拼 + 首字母）、
 * 路径面包屑、快捷入口（`~` 根菜单）与图标映射。
 *
 * 数据来自 `/Cube/MenuTree`：后端按库中源文计算并下发 `pinYin`/`initials`（B-06）。
 * 隐藏菜单（visible=false）不进入侧栏，但**参与搜索**——隐藏页可由链接打开，同样应能搜到；
 * 后端显式下发 `searchable=false` 的菜单（如租户关系页）只保留深链，不参与搜索。
 */
import type { MenuItem } from '@newlifex/cube';

/** 菜单搜索结果 */
export interface MenuSearchResult {
  /** 命中的菜单 */
  menu: MenuItem;
  /** 从顶层到当前菜单的显示名路径，如 `系统管理 › 用户` */
  path: string;
}

/** 扁平化菜单树（深度优先） */
export function flattenMenus(menus: MenuItem[]): MenuItem[] {
  const result: MenuItem[] = [];
  const walk = (items: MenuItem[]) => {
    for (const item of items) {
      result.push(item);
      if (item.children?.length) walk(item.children as MenuItem[]);
    }
  };
  walk(menus ?? []);
  return result;
}

/**
 * 过滤不可见菜单（`visible === false`），保留祖先链。
 *
 * @param menus 菜单树
 * @returns 新树
 */
export function visibleMenus(menus: MenuItem[]): MenuItem[] {
  const walk = (items: MenuItem[]): MenuItem[] => {
    const result: MenuItem[] = [];
    for (const item of items) {
      if ((item as { visible?: boolean }).visible === false) continue;
      const children = item.children?.length ? walk(item.children as MenuItem[]) : [];
      result.push(children.length || item.children?.length ? { ...item, children } : item);
    }
    return result;
  };
  return walk(menus ?? []);
}

/**
 * 按关键字过滤菜单树，保留命中节点的祖先链。
 *
 * 仅匹配名称（供侧栏过滤使用）；跨拼音/路径的模糊搜索见 {@link searchMenus}。
 *
 * @param menus 菜单树
 * @param keyword 关键字（空则原样返回）
 * @returns 过滤后的菜单树
 */
export function filterMenus(menus: MenuItem[], keyword: string): MenuItem[] {
  const text = (keyword ?? '').trim().toLowerCase();
  if (!text) return menus ?? [];
  const walk = (items: MenuItem[]): MenuItem[] => {
    const result: MenuItem[] = [];
    for (const item of items) {
      const hit = `${item.name ?? ''} ${item.displayName ?? ''}`.toLowerCase().includes(text);
      const children = item.children?.length ? walk(item.children as MenuItem[]) : [];
      if (hit || children.length) {
        result.push({ ...item, children: (children.length ? children : hit ? item.children : []) as MenuItem[] });
      }
    }
    return result;
  };
  return walk(menus ?? []);
}

/** 归一化 URL，便于与路由路径比较 */
function normalizeUrl(url?: string): string {
  return (url ?? '').trim().toLowerCase().replace(/\/+$/, '');
}

/** 是否为外链 */
export function isExternalMenuUrl(url?: string): boolean {
  return /^(?:https?:)?\/\//i.test((url ?? '').trim());
}

/**
 * 归一实际导航用的菜单地址。
 *
 * 兼容历史菜单中的 `~/` 与 `/~/` 应用根路径前缀，并清理重复斜杠；查询串与片段原样保留。
 * 站外地址和 `~` 快捷入口根标记不作改写。此函数用于“点击后去哪”，不参与菜单树精确匹配。
 *
 * @param url 后端下发的原始菜单地址
 * @returns 可直接交给 vue-router 的站内地址；站外地址原样返回
 */
export function normalizeMenuUrl(url?: string): string {
  const text = (url ?? '').trim();
  if (!text || text === QUICK_ROOT || isExternalMenuUrl(text)) return text;

  const hashIndex = text.indexOf('#');
  const hash = hashIndex >= 0 ? text.slice(hashIndex) : '';
  const withoutHash = hashIndex >= 0 ? text.slice(0, hashIndex) : text;
  const queryIndex = withoutHash.indexOf('?');
  const query = queryIndex >= 0 ? withoutHash.slice(queryIndex) : '';
  let path = queryIndex >= 0 ? withoutHash.slice(0, queryIndex) : withoutHash;

  if (path.startsWith('/~/')) path = path.slice(3);
  else if (path.startsWith('~/')) path = path.slice(2);

  return `/${path.split('/').filter(Boolean).join('/')}${query}${hash}`;
}

/**
 * 查找路径对应的菜单节点链（根 → 当前）。
 *
 * 采用**最长前缀匹配**：`/Admin/User/Edit` 也能命中 `/Admin/User`，避免深层路由丢失面包屑。
 *
 * @param menus 菜单树
 * @param path 当前路径，如 /School/Student
 * @returns 菜单链；未命中返回空数组
 */
export function findMenuChain(menus: MenuItem[], path: string): MenuItem[] {
  const target = normalizeUrl(path);
  if (!target) return [];
  let best: MenuItem[] = [];
  const walk = (items: MenuItem[], chain: MenuItem[]) => {
    for (const item of items) {
      const nextChain = [...chain, item];
      const url = normalizeUrl(item.url);
      if (url && (target === url || target.startsWith(`${url}/`))) {
        if (nextChain.length >= best.length) best = nextChain;
      }
      if (item.children?.length) walk(item.children as MenuItem[], nextChain);
    }
  };
  walk(menus ?? [], []);
  return best;
}

/** 带菜单描述的菜单节点：remark 由后端 /Cube/MenuTree 下发，共享 MenuItem 类型暂未声明 */
export interface MenuNode extends MenuItem {
  /** 菜单描述（列表页头右侧展示） */
  remark?: string;
}

/** 查找 URL 精确命中的菜单（忽略大小写与尾斜杠）；同 URL 优先可见菜单，隐藏菜单仅作兜底 */
function findExactMenu(menus: MenuItem[], path: string): MenuItem | null {
  const target = normalizeUrl(path);
  if (!target) return null;

  let hidden: MenuItem | null = null;
  const walk = (items: MenuItem[]): MenuItem | null => {
    for (const item of items) {
      if (normalizeUrl(item.url) === target) {
        if (item.visible !== false) return item;
        hidden ??= item;
      }
      if (item.children?.length) {
        const hit = walk(item.children as MenuItem[]);
        if (hit) return hit;
      }
    }
    return null;
  };
  return walk(menus ?? []) ?? hidden;
}

/** 列表页头文案 */
export interface ListPageHeader {
  /** 当前菜单显示名 */
  title: string;
  /** 当前菜单描述；无描述时为空串 */
  remark: string;
}

/**
 * 解析列表页头：左侧当前菜单名，右侧菜单描述（remark）。
 *
 * 优先按 URL 精确命中（忽略大小写与尾斜杠）；同 URL 重复时优先可见菜单，避免隐藏菜单覆盖正式菜单；
 * 未命中时回退 {@link findMenuChain} 的既有层级规则，保持深层路由兜底行为不变。
 * 未命中菜单或菜单名为空时返回 null，描述为空串时由调用方隐藏右侧。
 *
 * @param menus 菜单树
 * @param path 当前路由路径
 * @returns 页头文案；无可用菜单时返回 null
 */
export function resolveListPageHeader(menus: MenuItem[], path: string): ListPageHeader | null {
  const exact = findExactMenu(menus ?? [], path);
  const chain = exact ? [] : findMenuChain(menus ?? [], path);
  const current = (exact ?? chain[chain.length - 1]) as MenuNode | undefined;
  if (!current) return null;

  const title = (current.displayName ?? '').trim() || (current.name ?? '').trim();
  if (!title) return null;

  return { title, remark: String(current.remark ?? '').trim() };
}

/** 叶子菜单（有 URL 的可跳转项） */
export function leafMenus(menus: MenuItem[]): MenuItem[] {
  return flattenMenus(menus).filter((item) => !!item.url);
}

/** 快捷入口根路径（后端约定 `~` 表示快捷入口根菜单） */
export const QUICK_ROOT = '~';

/**
 * 是否快捷入口菜单（`~` 根下的一级菜单）。
 *
 * @param url 菜单地址
 * @returns 命中返回 true
 */
export function isQuickMenu(url?: string): boolean {
  const text = (url ?? '').trim();
  return text === QUICK_ROOT || text.startsWith(`${QUICK_ROOT}/`);
}

/**
 * 取快捷入口（`~` 根菜单下的可跳转项），最多 8 个。
 *
 * @param menus 菜单树
 * @returns 快捷入口数组
 */
export function quickMenus(menus: MenuItem[]): MenuItem[] {
  const root = (menus ?? []).find((item) => isQuickMenu(item.url) || item.name === QUICK_ROOT);
  if (!root) return [];
  const list: MenuItem[] = [];
  const walk = (items: MenuItem[]) => {
    for (const item of items) {
      if (item.url && !isQuickMenu(item.url)) list.push(item);
      else if (item.children?.length) walk(item.children as MenuItem[]);
    }
  };
  walk((root.children ?? []) as MenuItem[]);
  return list.slice(0, 8);
}

/** 后端 /Cube/MenuTree 下发的搜索开关：显式 false 表示页面只能从业务入口进入 */
interface SearchableMenu extends MenuItem {
  /** 是否参与菜单搜索；未下发时沿用旧行为（参与） */
  searchable?: boolean;
}

/** 参与搜索的菜单：有实际地址、不是 `~` 快捷入口根，且后端未显式声明 searchable=false */
function isSearchableMenu(menu: MenuItem): boolean {
  const url = (menu.url ?? '').trim();
  return !!url && !isQuickMenu(url) && (menu as SearchableMenu).searchable !== false;
}

/** 关键字切分：忽略大小写，空白分隔 */
export function searchTokens(keyword?: string): string[] {
  return (keyword ?? '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 0);
}

interface MenuPathInfo {
  path: string;
  pinYin: string;
  initials: string;
}

/** 沿 parentId 回溯拼接显示名路径与拼音；父链断裂或成环时安全退出 */
function menuPathInfo(map: Map<number, MenuItem>, menu: MenuItem): MenuPathInfo {
  const names: string[] = [];
  const pinyins: string[] = [];
  const initials: string[] = [];
  const visited = new Set<number>();
  let current: MenuItem | undefined = menu;

  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    const name = current.displayName || current.name;
    if (name) names.unshift(name);
    if (current.pinYin) pinyins.unshift(current.pinYin);
    if (current.initials) initials.unshift(current.initials);
    current = current.parentId ? map.get(current.parentId) : undefined;
  }

  return { path: names.join(' › '), pinYin: pinyins.join(' '), initials: initials.join(' ') };
}

/**
 * 匹配优先级（数字越小越靠前）。
 *
 * 0 完全相同，1 显示名前缀，2 首字母前缀，3 全拼前缀，4 名称前缀，
 * 5 显示名包含，6 名称包含，7 父路径拼音前缀，8 地址包含，9 其它。
 */
function scoreMenu(menu: MenuItem, keyword: string, info: MenuPathInfo): number {
  const title = (menu.displayName ?? '').toLowerCase();
  const name = (menu.name ?? '').toLowerCase();
  const path = (menu.url ?? '').toLowerCase();
  const initials = (menu.initials ?? '').toLowerCase();
  const pinyin = (menu.pinYin ?? '').toLowerCase();

  if (title === keyword) return 0;
  if (title.startsWith(keyword)) return 1;
  if (initials.startsWith(keyword)) return 2;
  if (pinyin.startsWith(keyword)) return 3;
  if (name.startsWith(keyword)) return 4;
  if (title.includes(keyword)) return 5;
  if (name.includes(keyword)) return 6;
  if (info.initials.toLowerCase().startsWith(keyword) || info.pinYin.toLowerCase().startsWith(keyword)) return 7;
  if (path.includes(keyword)) return 8;
  return 9;
}

/**
 * 菜单模糊搜索（B-06）：名称、菜单名、地址、拼音全拼、首字母与父级路径任一命中即可。
 *
 * 空格分隔多关键字时要求全部命中；隐藏菜单同样参与，显式 `searchable=false` 的菜单除外。
 *
 * @param menus 菜单树
 * @param keyword 搜索关键字
 * @param limit 最大返回条数
 * @returns 排序后的搜索结果
 */
export function searchMenus(menus: MenuItem[], keyword: string, limit = 12): MenuSearchResult[] {
  const tokens = searchTokens(keyword);
  if (!tokens.length) return [];

  const flat = flattenMenus(menus);
  const map = new Map(flat.map((item) => [item.id, item]));
  const candidates: Array<{ menu: MenuItem; info: MenuPathInfo }> = [];

  for (const menu of flat) {
    if (!isSearchableMenu(menu)) continue;
    const info = menuPathInfo(map, menu);
    const haystack = [
      menu.displayName,
      menu.name,
      menu.url,
      menu.pinYin,
      menu.initials,
      info.path,
      info.pinYin,
      info.initials,
    ]
      .join(' ')
      .toLowerCase();
    if (!tokens.every((token) => haystack.includes(token))) continue;
    candidates.push({ menu, info });
  }

  const first = tokens[0];
  candidates.sort((a, b) => {
    const scoreA = scoreMenu(a.menu, first, a.info);
    const scoreB = scoreMenu(b.menu, first, b.info);
    return scoreA !== scoreB ? scoreA - scoreB : a.info.path.length - b.info.path.length;
  });

  return candidates.slice(0, limit).map(({ menu, info }) => ({ menu, path: info.path }));
}

/**
 * 后端图标名（FontAwesome / Element Plus / 语义名 / MDI）→ Material Design Icons 名称。
 *
 * 键为小写、去前缀、去分隔符后的紧凑写法。
 */
const MDI_ALIASES: Record<string, string> = {
  // FontAwesome（MVC 皮肤时代）
  'fa-home': 'mdi-home',
  'fa-dashboard': 'mdi-view-dashboard',
  'fa-user': 'mdi-account',
  'fa-users': 'mdi-account-group',
  'fa-cog': 'mdi-cog',
  'fa-cogs': 'mdi-cogs',
  'fa-gear': 'mdi-cog',
  'fa-gears': 'mdi-cogs',
  'fa-table': 'mdi-table',
  'fa-list': 'mdi-format-list-bulleted',
  'fa-file': 'mdi-file',
  'fa-folder': 'mdi-folder',
  'fa-chart': 'mdi-chart-bar',
  'fa-bar-chart': 'mdi-chart-bar',
  'fa-line-chart': 'mdi-chart-line',
  'fa-calendar': 'mdi-calendar',
  'fa-clock': 'mdi-clock-outline',
  'fa-book': 'mdi-book',
  'fa-shield': 'mdi-shield-check',
  'fa-lock': 'mdi-lock',
  'fa-globe': 'mdi-earth',
  'fa-sitemap': 'mdi-sitemap',
  'fa-database': 'mdi-database',
  'fa-envelope': 'mdi-email',
  'fa-bell': 'mdi-bell',
  'fa-cube': 'mdi-cube',
  'fa-apps': 'mdi-apps',
  // Element Plus 组件名（数据库当前主流）
  monitor: 'mdi-monitor-dashboard',
  userfilled: 'mdi-account-group',
  circleplus: 'mdi-shield-account',
  operation: 'mdi-format-list-checks',
  databoard: 'mdi-database',
  odometer: 'mdi-speedometer',
  dataline: 'mdi-map-marker-radius',
  document: 'mdi-file-document',
  homefilled: 'mdi-home',
  files: 'mdi-folder-multiple',
  timer: 'mdi-history',
  tools: 'mdi-cog',
  // 语义名（实体名 / 通用词）
  user: 'mdi-account',
  users: 'mdi-account-group',
  role: 'mdi-shield-account',
  menu: 'mdi-menu',
  log: 'mdi-history',
  logs: 'mdi-history',
  db: 'mdi-database',
  lov: 'mdi-format-list-checks',
  area: 'mdi-map-marker-radius',
  app: 'mdi-apps',
  apps: 'mdi-apps',
  attachment: 'mdi-paperclip',
  cron: 'mdi-calendar-clock',
  cronjob: 'mdi-calendar-clock',
  widget: 'mdi-view-dashboard-variant',
  tenant: 'mdi-office-building',
  building: 'mdi-office-building',
  dashboard: 'mdi-view-dashboard',
  setting: 'mdi-cog-outline',
  settings: 'mdi-cog-outline',
  star: 'mdi-star',
  documentfile: 'mdi-file-document',
  file: 'mdi-file',
  folder: 'mdi-folder',
  home: 'mdi-home',
  clock: 'mdi-clock-outline',
  calendar: 'mdi-calendar',
  mail: 'mdi-email',
  email: 'mdi-email',
  notification: 'mdi-bell',
  bell: 'mdi-bell',
  table: 'mdi-table',
  chart: 'mdi-chart-bar',
  database: 'mdi-database',
  lock: 'mdi-lock',
  key: 'mdi-key',
  globe: 'mdi-earth',
  earth: 'mdi-earth',
};

/** 未识别图标名的兜底图标 */
export const FALLBACK_MENU_ICON = 'mdi-apps';

/**
 * 解析图标名对应的 MDI 名称；未识别返回空串，便于调用方继续用菜单名兜底。
 *
 * @param icon 保存的图标名（fa-* / Element Plus 名 / mdi-* / 语义名）
 * @returns mdi-* 图标名；未识别返回空串
 */
export function resolveMenuIconName(icon?: string | null): string {
  const raw = (icon ?? '').trim();
  if (!raw) return '';
  const lower = raw.toLowerCase();
  if (MDI_ALIASES[lower]) return MDI_ALIASES[lower];
  // 已是合法 mdi 名称时原样保留，避免被语义别名改写（mdi-user 不应变成 mdi-account）
  if (lower.startsWith('mdi-')) return lower;
  // fa-solid fa-users 之类多 class 写法取最后一段
  const parts = lower.split(/\s+/).filter(Boolean);
  if (parts.length > 1) {
    const last = parts[parts.length - 1];
    if (MDI_ALIASES[last]) return MDI_ALIASES[last];
  }
  const key = lower
    .replace(/^el-icon-/, '')
    .replace(/^mdi-/, '')
    .replace(/^fa-/, '')
    .replace(/[\s_-]+/g, '');
  if (MDI_ALIASES[key]) return MDI_ALIASES[key];
  // 驼峰名（UserFilled / DataBoard）拆成连字符写法再查一次
  const dashed = raw
    .replace(/^el-icon-/i, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[\s_]+/g, '-')
    .toLowerCase();
  if (MDI_ALIASES[dashed]) return MDI_ALIASES[dashed];
  // FontAwesome 未识别时退化为同名 mdi（如 fa-edit → mdi-edit）
  if (lower.startsWith('fa-')) return `mdi-${lower.substring(3)}`;
  return '';
}

/**
 * 将图标名映射为 Material Design Icons 名称。
 *
 * @param icon 后端图标名
 * @returns mdi-* 图标名；未识别返回通用图标
 */
export function resolveMenuIcon(icon?: string): string {
  return resolveMenuIconName(icon) || FALLBACK_MENU_ICON;
}
