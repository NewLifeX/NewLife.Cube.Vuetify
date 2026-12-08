/**
 * 搜索项控件解析（SPA-20r 关联字段模糊搜索）。
 *
 * 搜索区在渲染前先把字段解析成一种控件形态，避免"外键列退化成最小值/最大值数字区间"：
 * - `keyword`：统一关键字框；
 * - `user`：用户远程模糊选择（`/Cube/UserSearch?key=`），提交用户编号；
 * - `map`：其它关联表的远程模糊选择（`mapProvider`），提交关联键；
 * - `select`：后端下发了 `dataSource`（枚举 / 小关联表），一律下拉；
 * - `range`：区间（数值 / 日期 / 时间）；
 * - `hidden`：无数据源、无映射的数值列，按约定不渲染该搜索项；
 * - `text`：普通文本。
 *
 * 元数据字段名可能是 PascalCase（`mapProvider` 的 `entity/key/display/table`），
 * 也可能是 camelCase 或被序列化成字符串，取值一律容错（见 {@link readMapProvider}）。
 */
import type { DataField } from '@newlifex/cube';

/** 搜索控件形态 */
export type SearchControl = 'keyword' | 'user' | 'map' | 'select' | 'range' | 'hidden' | 'text';

/** 关联表信息（后端 `/meta.search` 的 `mapProvider`） */
export interface MapProviderMeta {
  /** 实体名，如 User / Tenant / Department */
  entity?: string;
  /** 关联键字段名 */
  key?: string;
  /** 关联表主显示字段名 */
  display?: string;
  /** 关联表名，用于兜底接口地址 */
  table?: string;
}

/** 数值列（无数据源时区间查询对运维无意义，不提供搜索项） */
const NUMERIC_TYPES = new Set([
  'int16',
  'int32',
  'int64',
  'uint16',
  'uint32',
  'uint64',
  'byte',
  'sbyte',
  'single',
  'double',
  'decimal',
  'float',
]);

/** 关键字字段 */
export function isKeywordSearchField(field: DataField): boolean {
  const name = (field.name ?? '').trim().toLowerCase();
  return field.kind === 'keyword' || name === 'q' || name === 'keyword';
}

/** 用户字段（后端 `itemType=user`，含 Map 虚拟关联） */
export function isUserSearchField(field: DataField): boolean {
  return (field.itemType ?? '').trim().toLowerCase() === 'user';
}

/** 后端是否下发取值字典 */
export function hasSearchDataSource(field: DataField): boolean {
  return !!field.dataSource && Object.keys(field.dataSource).length > 0;
}

/** 取值字段：PascalCase 或 camelCase 都能读到 */
function pickText(source: Record<string, unknown>, names: string[]): string {
  for (const name of names) {
    const value = source[name];
    if (value !== undefined && value !== null && String(value).trim() !== '') return String(value).trim();
  }
  return '';
}

/**
 * 读取关联表信息：兼容 camelCase / PascalCase，以及被序列化成 JSON 字符串的值。
 *
 * @param field 字段元数据
 * @returns 关联表信息；字段没有 `mapProvider` 时返回 null
 */
export function readMapProvider(field: Pick<DataField, 'name'> | undefined | null): MapProviderMeta | null {
  if (!field) return null;
  const raw = (field as unknown as Record<string, unknown>).mapProvider;
  if (!raw) return null;

  let source: Record<string, unknown>;
  if (typeof raw === 'string') {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      source = parsed as Record<string, unknown>;
    } catch {
      return null;
    }
  } else if (typeof raw === 'object') {
    source = raw as Record<string, unknown>;
  } else {
    return null;
  }

  const meta: MapProviderMeta = {
    entity: pickText(source, ['entity', 'Entity']) || undefined,
    key: pickText(source, ['key', 'Key']) || undefined,
    display: pickText(source, ['display', 'Display']) || undefined,
    table: pickText(source, ['table', 'Table']) || undefined,
  };
  // 至少要有实体或表名，否则无法推导列表接口，按"没有映射"处理
  if (!meta.entity && !meta.table) return null;
  return meta;
}

/**
 * 关联键：优先 `mapField`，其次由关联表的 key 推导，最后退回字段名。
 *
 * 显示列（如 `UserName`）自身不是提交键时，元数据的 `mapField`（`UserId`）才是；
 * 搜索区读写的一律是这个键。
 *
 * @param field 字段元数据
 * @param provider 关联表信息
 * @returns 提交用的关联键字段名
 */
export function mapKeyOf(field: DataField, provider: MapProviderMeta | null): string {
  return (field.mapField || provider?.key || field.name || '').trim();
}

/**
 * 关联表列名：优先 `mapProvider.table`，其次由实体名推导。
 *
 * @param provider 关联表信息
 * @returns 用于拼列表接口的表名；不可用时返回空串
 */
export function mapTableOf(provider: MapProviderMeta | null): string {
  const table = (provider?.table ?? '').trim();
  if (table) return table;
  const entity = (provider?.entity ?? '').trim();
  return entity;
}

/** 远程关联检索接口（不含查询参数） */
export interface MapSearchEndpoint {
  /** 请求地址 */
  url: string;
  /** 关键字参数名：用户接口是 `key`，实体列表接口是 `q` */
  keywordParam: 'key' | 'q';
  /** 固定附加参数（实体列表接口取前 20 条） */
  params?: Record<string, unknown>;
}

/** PascalCase 化：`tenantUser` → `TenantUser`，`/Admin/tenantUser` → `Admin/TenantUser` */
export function toPascalCase(value: string): string {
  return (value ?? '')
    .trim()
    .replace(/^\/+/, '')
    .split('/')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('/');
}

/**
 * 解析关联字段的远程检索接口。
 *
 * 用户实体走 `/Cube/UserSearch?key=`（后台专用的模糊检索）；其它实体走标准列表接口
 * `/api/{entity}?q=`，由后端统一分页并取前 20 条。
 *
 * @param provider 关联表信息
 * @returns 接口地址与参数；关联信息不可用时返回 null
 */
export function resolveMapSearchEndpoint(provider: MapProviderMeta | null): MapSearchEndpoint | null {
  if (!provider) return null;
  const entity = (provider.entity ?? '').trim();
  if (entity.toLowerCase() === 'user') return { url: '/Cube/UserSearch', keywordParam: 'key' };

  const table = mapTableOf(provider);
  if (!table) return null;
  // 关联表可能自带区域前缀（如 Admin），保持原样并只做大写化，避免拼出错误路径
  return { url: `/api/${toPascalCase(table)}`, keywordParam: 'q', params: { pageSize: 20 } };
}

/**
 * 解析搜索控件形态。
 *
 * 优先级：关键字 → 用户 → 数据源/枚举下拉 → 关联表远程检索 → 区间 → 数值隐藏 → 文本。
 * 外键（`mapField`/`mapProvider`）绝不落入区间分支。
 *
 * @param field 搜索字段元数据
 * @returns 搜索控件形态
 */
export function resolveSearchControl(field: DataField): SearchControl {
  if (isKeywordSearchField(field)) return 'keyword';
  if (isUserSearchField(field)) return 'user';

  // 后端下发了取值字典：枚举 / 小关联表一律下拉，不允许手输或数值区间
  if (hasSearchDataSource(field)) return 'select';
  if (field.typeName === 'Boolean') return 'select';

  // 关联表映射：大基数（无 dataSource）时远程模糊选择，提交关联键
  if (readMapProvider(field)) return 'map';

  // 无数据源、无映射的数值列：按约定不提供搜索项
  const type = (field.typeName ?? '').trim().toLowerCase();
  if (field.kind === 'range') return 'range';
  if (NUMERIC_TYPES.has(type)) return 'hidden';

  // 日期 / 时间回落到区间
  if (type === 'datetime' || type === 'datetimeoffset' || type === 'date' || type === 'timespan') return 'range';

  return 'text';
}

/**
 * 搜索区最终可见字段：剔除 `hidden` 与关键字字段（关键字固定在搜索按钮左侧单独渲染）。
 *
 * @param fields 搜索字段元数据
 * @returns 需要在条件区渲染的字段
 */
export function visibleSearchFields(fields: DataField[]): DataField[] {
  return fields.filter((field) => {
    const control = resolveSearchControl(field);
    return control !== 'hidden' && control !== 'keyword';
  });
}
