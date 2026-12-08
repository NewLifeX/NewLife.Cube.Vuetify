import { describe, expect, it } from 'vitest';
import type { DataField } from '@newlifex/cube';
import {
  cellClampStyle,
  CLAMP_MIN_WIDTH,
  isFixedWidthRange,
  resolveColumnWidthRange,
  resolveFixedColumnWidth,
  shouldClampColumn,
  usesFluidColumn,
} from '@/utils/columnWidth';

/**
 * 真实元数据（实测 `GET /api/Admin/Log/meta` 与 `/api/Admin/OAuthConfig/meta`）：
 * Log 页 `Remark(320-640)` / `Action(120-220)` / `TraceId(80-160)` / `CreateTime(90-160)`。
 */
const field = (patch: Record<string, unknown>): DataField =>
  ({ name: String(patch.name ?? 'F'), typeName: 'String', ...patch }) as unknown as DataField;

describe('列宽最小最大自适应（SPA-21s，真实元数据取值）', () => {
  it('Log 页四组真实区间解析正确', () => {
    expect(resolveColumnWidthRange(field({ name: 'Remark', minWidth: 320, columnMaxWidth: 640 }))).toEqual({ min: 320, max: 640 });
    expect(resolveColumnWidthRange(field({ name: 'Action', minWidth: 120, columnMaxWidth: 220 }))).toEqual({ min: 120, max: 220 });
    expect(resolveColumnWidthRange(field({ name: 'TraceId', minWidth: 80, columnMaxWidth: 160 }))).toEqual({ min: 80, max: 160 });
    expect(resolveColumnWidthRange(field({ name: 'CreateTime', typeName: 'DateTime', minWidth: 90, columnMaxWidth: 160 }))).toEqual({
      min: 90,
      max: 160,
    });
  });

  it('单元格拿到 min-width / max-width 各自的真实值（不是 minmax 字符串）', () => {
    expect(cellClampStyle(field({ name: 'Remark', minWidth: 320, columnMaxWidth: 640 }))).toEqual({ minWidth: '320px', maxWidth: '640px' });
    expect(cellClampStyle(field({ name: 'Action', minWidth: 120, columnMaxWidth: 220 }))).toEqual({ minWidth: '120px', maxWidth: '220px' });
    expect(cellClampStyle(field({ name: 'TraceId', minWidth: 80, columnMaxWidth: 160 }))).toEqual({ minWidth: '80px', maxWidth: '160px' });
    expect(cellClampStyle(field({ name: 'CreateTime', typeName: 'DateTime', minWidth: 90, columnMaxWidth: 160 }))).toEqual({
      minWidth: '90px',
      maxWidth: '160px',
    });
  });

  it('区间列交给表格自适应且需要省略，未声明的列保持原列宽规范', () => {
    for (const f of [
      field({ name: 'Remark', minWidth: 320, columnMaxWidth: 640 }),
      field({ name: 'Action', minWidth: 120, columnMaxWidth: 220 }),
      field({ name: 'TraceId', minWidth: 80, columnMaxWidth: 160 }),
      field({ name: 'CreateTime', minWidth: 90, columnMaxWidth: 160 }),
    ]) {
      expect(usesFluidColumn(f)).toBe(true);
      expect(shouldClampColumn(f)).toBe(true);
      // 自适应列不设定宽
      expect(resolveFixedColumnWidth(f)).toBeUndefined();
    }

    const plain = field({ name: 'Category', typeName: 'String' });
    expect(resolveColumnWidthRange(plain)).toBeNull();
    expect(usesFluidColumn(plain)).toBe(false);
    expect(shouldClampColumn(plain)).toBe(false);
    expect(cellClampStyle(plain)).toEqual({});
    expect(resolveFixedColumnWidth(plain)).toBeUndefined();
  });

  it('只声明下限不省略、只声明上限按兜底下限省略、区间相等即固定宽度', () => {
    const minOnly = field({ name: 'A', minWidth: 140 });
    expect(resolveColumnWidthRange(minOnly)).toEqual({ min: 140, max: 100000 });
    expect(shouldClampColumn(minOnly)).toBe(false);
    expect(usesFluidColumn(minOnly)).toBe(true);

    const maxOnly = field({ name: 'B', columnMaxWidth: 220 });
    expect(cellClampStyle(maxOnly)).toEqual({ minWidth: `${CLAMP_MIN_WIDTH}px`, maxWidth: '220px' });

    const equal = field({ name: 'C', minWidth: 120, columnMaxWidth: 120 });
    expect(isFixedWidthRange({ min: 120, max: 120 })).toBe(true);
    expect(usesFluidColumn(equal)).toBe(false);
    expect(resolveFixedColumnWidth(equal)).toBe(120);
  });

  it('区间写反时按较大值定宽，避免浏览器按非法 CSS 处理', () => {
    expect(resolveColumnWidthRange(field({ name: 'D', minWidth: 260, columnMaxWidth: 180 }))).toEqual({ min: 260, max: 260 });
    expect(resolveFixedColumnWidth(field({ name: 'D', minWidth: 260, columnMaxWidth: 180 }))).toBe(260);
  });

  it('PascalCase 与数字字符串同样识别', () => {
    expect(resolveColumnWidthRange(field({ name: 'E', MinWidth: 100, ColumnMaxWidth: 180 }))).toEqual({ min: 100, max: 180 });
    expect(resolveColumnWidthRange(field({ name: 'F', minWidth: '90', columnMaxWidth: '90' }))).toEqual({ min: 90, max: 90 });
  });
});
