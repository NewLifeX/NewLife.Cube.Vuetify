/**
 * 列宽最小最大自适应（SPA-21s）。
 *
 * 后端 `ListField.MinWidth` / `ColumnMaxWidth` 下发为元数据 `minWidth` / `columnMaxWidth`
 * （实测：Log 页 `Remark(320-640)`、`Action(120-220)`、`TraceId(80-160)`、`CreateTime(90-160)`；
 * OAuth 配置 `AppId/Server/GrantType/Scope/AppUrl/FieldMap` 均为 `120-260`）。
 *
 * **为什么不用 `minmax()` 作为列宽**：`minmax(a, b)` 只在 CSS Grid 的 `grid-template-columns` 里合法，
 * `<col width>` / `v-data-table` 的 `width` 需要具体像素；一旦塞进去，Vuetify 会给整张表加
 * `table-layout: fixed`，浏览器把非法宽度按 0 处理，列被压扁、下限丢失，反而比不设更差。
 *
 * 因此真实实现是两段式：
 * 1. **列**：声明了区间的列不参与定宽（`undefined` → 表格按内容 auto 布局），未声明的列沿用原有列宽规范；
 * 2. **单元格**：按上限 `max-width` 夹住、按下限 `min-width` 撑开，超出即省略（`ellipsis`），悬浮看全文。
 *
 * 区间相等等价固定宽度（按该像素定宽，不需要再省略）。
 */
import type { DataField } from '@newlifex/cube';

/** 列宽区间 */
export interface ColumnWidthRange {
  /** 最小宽度（像素） */
  min: number;
  /** 最大宽度（像素） */
  max: number;
}

/** 区间无法作为合法 CSS 时使用的上限兜底 */
const UNBOUNDED = 100000;

/** 未声明下限时，省略单元格的最小宽度（保证短内容也有阅读宽度） */
export const CLAMP_MIN_WIDTH = 6 * 16;

/** 元数据取数：兼容 camelCase / PascalCase，数字字符串也能识别 */
function readNumber(field: DataField, names: string[]): number | undefined {
  const record = field as unknown as Record<string, unknown>;
  for (const name of names) {
    const raw = record[name];
    if (raw === undefined || raw === null || raw === '') continue;
    const value = Number(raw);
    if (Number.isFinite(value) && value > 0) return Math.round(value);
  }
  return undefined;
}

/**
 * 读取列宽区间。
 *
 * @param field 字段元数据
 * @returns 归一后的区间；未声明（或声明无效）时返回 null
 */
export function resolveColumnWidthRange(field: DataField): ColumnWidthRange | null {
  const minRaw = readNumber(field, ['minWidth', 'MinWidth']);
  const maxRaw = readNumber(field, ['columnMaxWidth', 'ColumnMaxWidth']);
  if (minRaw === undefined && maxRaw === undefined) return null;

  const min = minRaw ?? 1;
  const max = maxRaw ?? UNBOUNDED;
  if (max < min) {
    // 元数据写反：按较大的值定宽，避免浏览器按非法 CSS 处理
    const fixed = Math.max(min, max);
    return { min: fixed, max: fixed };
  }
  return { min, max };
}

/**
 * 区间是否等价于固定宽度（上下限相等）。
 *
 * @param range 列宽区间
 * @returns 是否按固定宽度渲染
 */
export function isFixedWidthRange(range: ColumnWidthRange): boolean {
  return range.min === range.max;
}

/**
 * 声明了列宽区间的列是否交给表格自适应（不设固定宽度）。
 *
 * 真实实现：返回 true 时 `headers[].width = undefined`，单元格再用 {@link cellClampStyle} 夹上下限。
 * 区间相等（固定宽度）时返回 false，由调用方用 {@link resolveFixedColumnWidth} 取定宽。
 *
 * @param field 字段元数据
 * @returns 是否需要自适应
 */
export function usesFluidColumn(field: DataField): boolean {
  const range = resolveColumnWidthRange(field);
  return !!range && !isFixedWidthRange(range);
}

/**
 * 固定宽度：仅当区间相等时返回像素；其余情况返回 undefined（交给原有列宽规范）。
 *
 * @param field 字段元数据
 * @returns 固定像素宽度或 undefined
 */
export function resolveFixedColumnWidth(field: DataField): number | undefined {
  const range = resolveColumnWidthRange(field);
  return range && isFixedWidthRange(range) ? range.min : undefined;
}

/**
 * 是否需要在单元格启用"超长省略 + 悬浮全文"。
 *
 * 声明了**有限上限**的列才省略；只声明下限的列不截断。
 *
 * @param field 字段元数据
 * @returns 是否限制单元格宽度
 */
export function shouldClampColumn(field: DataField): boolean {
  const range = resolveColumnWidthRange(field);
  return !!range && range.max < UNBOUNDED;
}

/**
 * 单元格内联样式：限制最大宽度并单行省略。
 *
 * 返回 `minWidth`（下限，缺失时用 {@link CLAMP_MIN_WIDTH}）与 `maxWidth`（上限），
 * 配合 `.cell-truncate` 的 `overflow:hidden; text-overflow:ellipsis; white-space:nowrap`，
 * 即"区间内按内容撑开、超出上限省略、悬浮看全文"。
 *
 * @param field 字段元数据
 * @returns 内联样式；未声明上限时返回空对象
 */
export function cellClampStyle(field: DataField): Record<string, string> {
  const range = resolveColumnWidthRange(field);
  if (!range || range.max >= UNBOUNDED) return {};
  const min = range.min > 1 ? range.min : CLAMP_MIN_WIDTH;
  return { minWidth: `${min}px`, maxWidth: `${range.max}px` };
}
