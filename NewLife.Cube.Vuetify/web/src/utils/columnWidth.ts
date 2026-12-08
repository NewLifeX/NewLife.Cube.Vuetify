/**
 * 列宽区间自适应（SPA-21s）。
 *
 * 后端 `ListField.MinWidth` / `ColumnMaxWidth` 下发为元数据 `minWidth` / `columnMaxWidth`。
 * 声明了区间的列交给表格按内容撑开，并在上限处省略、悬浮看全文；未声明的列保持原有
 * 列宽规范（`resolveColumnWidth`），行为不变。
 *
 * 关键取舍：
 * - 区间相等等价于固定宽度，直接按该宽度定宽，不参与自适应；
 * - 下限缺失或非法时以 1px 兜底（只约束上限）；
 * - 上限缺失或非法时以极大值兜底（只约束下限）；
 * - 上限小于下限时取大值作为唯一宽度，避免浏览器按非法 CSS 直接按内容撑满、丢掉省略。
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
    // 元数据写反：按较大的值定宽，仍然可省略
    const fixed = Math.max(min, max);
    return { min: fixed, max: fixed };
  }
  return { min, max };
}

/**
 * 区间是否等价于固定宽度（上下限相等）或上下限把内容夹成唯一宽度。
 *
 * @param range 列宽区间
 * @returns 是否按固定宽度渲染
 */
export function isFixedWidthRange(range: ColumnWidthRange): boolean {
  return range.min === range.max;
}

/**
 * 列宽 CSS：声明区间的列输出 `minmax(下限, 上限)`，否则返回 undefined 交由原有列宽规范。
 *
 * @param field 字段元数据
 * @returns 宽度值（数字或 CSS 表达式）；未声明区间时返回 undefined
 */
export function resolveColumnWidthStyle(field: DataField): number | string | undefined {
  const range = resolveColumnWidthRange(field);
  if (!range) return undefined;
  if (isFixedWidthRange(range)) return range.min;
  return `minmax(${range.min}px, ${range.max}px)`;
}

/**
 * 是否需要在单元格启用"超长省略 + 悬浮全文"。
 *
 * 声明了上限（有限值）的列才省略；只声明下限的列不截断。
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
 * @param field 字段元数据
 * @returns 内联样式；未声明上限时返回空对象
 */
export function cellClampStyle(field: DataField): Record<string, string> {
  const range = resolveColumnWidthRange(field);
  if (!range || range.max >= UNBOUNDED) return {};
  return { maxWidth: `${range.max}px` };
}
