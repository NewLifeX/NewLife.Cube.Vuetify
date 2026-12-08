/**
 * 搜索项控件解析（SPA-20r 关联字段模糊搜索）。
 *
 * 搜索区在渲染前先把字段解析成一种控件形态，避免"外键列退化成最小值/最大值数字区间"：
 * - `keyword`：统一关键字框；
 * - `user`：用户远程模糊选择（`/Cube/UserSearch?key=`），提交用户编号；
 * - `map`：其它关联表的远程模糊选择（`mapProvider`），提交关联键；
 * - `select`：后端下发了 `dataSource`（枚举 / 小关联表），一律下拉；
 * - `range`：区间（数值 / 日期 / 时间）；
 * - `hidden`：仅用于**后端自动附加、用户无法配置的裸过滤列**（无显示名且无数据源/映射），
 *   例如 `UserOnline` 的 `SessionId`/`AppId`；用户自己配置过的字段（哪怕裸 `Int32`）一律保留；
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
  /** 关键字参数名：用户接口与通用实体列表都用 `key`（`q` 只有 User/Area 认，Administrative 实体一律不认） */
  keywordParam: 'key';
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

/** 区域相关的实体（无 `AdminArea` 标记，路由为 `/api/Cube/{entity}`） */
const CUBE_AREA_ENTITIES = new Set(['area', 'cronjob']);

/**
 * 推断实体所属区域。
 *
 * `mapProvider` 只给 `entity`/`table`，不带区域；`AdminArea`/`CubeArea` 是 `AreaBase` 子类而不是
 * 可下发属性，因此这里按已知区域归类：
 * - `table` 自带前缀（`Admin/User`、`Cube/Area`）→ 用前缀；
 * - 已知 Cube 区域实体（`Area`/`CronJob`）→ `Cube`；
 * - 其余 → `Admin`（部门、角色、用户、租户等都在系统管理）。
 *
 * @param provider 关联表信息
 * @returns `{ area, entity }`；无法推导时返回 null
 */
export function resolveAreaEntity(provider: MapProviderMeta | null): { area: string; entity: string } | null {
  if (!provider) return null;
  const table = mapTableOf(provider);
  if (!table) return null;
  const parts = table.split('/').filter(Boolean);
  if (parts.length >= 2) return { area: toPascalCase(parts[0]), entity: toPascalCase(parts.slice(1).join('/')) };
  const entity = toPascalCase(parts[0]);
  const area = CUBE_AREA_ENTITIES.has(entity.toLowerCase()) ? 'Cube' : 'Admin';
  return { area, entity };
}

/**
 * 解析关联字段的远程检索接口。
 *
 * - 用户实体走 `/Cube/UserSearch?key=`（后台专用的模糊检索，注意**不能**加 `/api` 前缀，否则 404）；
 * - 其它实体走标准列表接口 `/api/{area}/{entity}?key=`，由后端统一分页并取前 20 条。
 *
 * 关键字参数统一用 `key`：实测 `/api/Admin/{Department|Role|Tenant}?q=admin` 返回 0 条（静默不匹配），
 * 只有 User/Area 认 `q`；`key` 在所有实体上都可用。
 *
 * @param provider 关联表信息
 * @returns 接口地址与参数；关联信息不可用时返回 null
 */
export function resolveMapSearchEndpoint(provider: MapProviderMeta | null): MapSearchEndpoint | null {
  if (!provider) return null;
  const entity = (provider.entity ?? '').trim();
  if (entity.toLowerCase() === 'user') return { url: '/Cube/UserSearch', keywordParam: 'key' };

  const located = resolveAreaEntity(provider);
  if (!located) return null;
  return { url: `/api/${located.area}/${located.entity}`, keywordParam: 'key', params: { pageSize: 20 } };
}

/**
 * 是否为"用户主动配置"的过滤字段。
 *
 * 判据来自实测元数据：后端在 `SearchFields` 里显式 `Add` 出来的字段都带 `displayName`（几乎都带
 * `description`），而 `UserOnline.SessionId/AppId` 这类被自动附加的裸列只有 `displayName` 没有
 * `description`。因此把"有 `description`"当作人工配置的正向信号；没有该信号时继续看下方特征。
 *
 * @param field 搜索字段元数据
 * @returns 是否应保留为可编辑搜索项
 */
export function isConfiguredSearchField(field: DataField): boolean {
  return (field.description ?? '').trim() !== '';
}

/**
 * 是否为后端自动附加、用户无法配置的裸过滤列（隐藏候选）。
 *
 * 仅当同时满足下列条件才考虑隐藏，任何一项不满足都保守保留（多显示一个数字框远比隐藏用户条件安全）：
 * - 非主键、非外键（无 `mapField`、无 `mapProvider`、无 `itemType`）；
 * - 无 `dataSource`、无 `lovCode`；
 * - 非数值列（数值列即使隐藏判断失败也只是显示一个数字框，不参与本判据）；
 * - 没有人工配置特征（无 `description`）。
 *
 * 实测：`UserOnline.UserId` 是 `itemType=user`（用户搜索），`SessionId`/`AppId` 是 String 且无描述；
 * `Role.TenantId` 这类用户自己加的裸 `Int32` 不能隐藏，因此数值列整体不列入隐藏。
 *
 * @param field 搜索字段元数据
 * @returns 是否属于自动附加的外键/主键裸列
 */
export function isAutoAttachedFilterField(field: DataField): boolean {
  if (field.primaryKey) return false;
  if (field.mapField || readMapProvider(field) || (field.itemType ?? '').trim() !== '') return false;
  if (hasSearchDataSource(field) || field.lovCode) return false;
  if (isConfiguredSearchField(field)) return false;
  const type = (field.typeName ?? '').trim().toLowerCase();
  // 数值列不隐藏：`Role.TenantId`/`Department.ParentId` 之类的用户过滤条件必须保留
  if (NUMERIC_TYPES.has(type)) return false;
  // 只有后端自动补的裸文本列（SessionId/AppId）才隐藏；其余文本（如关键字、名称）保留
  return type === 'string' || type === '';
}

/**
 * 解析搜索控件形态。
 *
 * 优先级：关键字 → 用户 → 数据源/枚举下拉 → 关联表远程检索 → 区间 → 自动附加裸列隐藏 → 文本。
 * 外键（`mapField`/`mapProvider`）绝不落入区间分支；用户配置的裸数值条件一律保留。
 *
 * @param field 搜索字段元数据
 * @returns 搜索控件形态
 */
export function resolveSearchControl(field: DataField): SearchControl {
  if (isKeywordSearchField(field)) return 'keyword';
  if (isUserSearchField(field)) return 'user';

  // 有 mapProvider（不论有没有 dataSource）：外键关联，有取值字典用小下拉，否则远程模糊搜索
  const provider = readMapProvider(field);
  if (provider) return hasSearchDataSource(field) ? 'select' : 'map';

  // 后端下发了取值字典：枚举 / 小关联表一律下拉，不允许手输或数值区间
  if (hasSearchDataSource(field)) return 'select';
  if (field.typeName === 'Boolean') return 'select';

  const type = (field.typeName ?? '').trim().toLowerCase();
  // 有 mapField 但没有 mapProvider：无法确定关联表，按"无映射"处理，数值列保留为数字框，绝不走 range
  if (field.kind === 'range') return 'range';

  // 仅隐藏后端自动附加的裸列（SessionId/AppId 之类）；用户配置的字段一律保留
  if (isAutoAttachedFilterField(field)) return 'hidden';

  // 日期 / 时间回落到区间；数值列保留单个数字输入（区间在这里没有意义，但用户自己配置的条件不能丢）
  if (type === 'datetime' || type === 'datetimeoffset' || type === 'date' || type === 'timespan') return 'range';
  if (NUMERIC_TYPES.has(type)) return 'text';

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
