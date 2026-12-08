import { describe, expect, it } from 'vitest';
import type { DataField } from '@newlifex/cube';
import {
  cellClampStyle,
  isFixedWidthRange,
  resolveColumnWidthRange,
  resolveColumnWidthStyle,
  shouldClampColumn,
} from '@/utils/columnWidth';

const field = (patch: Record<string, unknown>): DataField =>
  ({ name: String(patch.name ?? 'F'), ...patch }) as unknown as DataField;
const UNBOUNDED = 100000;

describe('列宽最小最大自适应（SPA-21s）', () => {
  it('读区间：camelCase / PascalCase / 数字字符串都识别，相等区间等价固定宽度', () => {
    expect(resolveColumnWidthRange(field({ name: 'A', minWidth: 120, columnMaxWidth: 240 }))).toEqual({ min: 120, max: 240 });
    expect(resolveColumnWidthRange(field({ name: 'B', MinWidth: 100, ColumnMaxWidth: 180 }))).toEqual({ min: 100, max: 180 });
    expect(resolveColumnWidthRange(field({ name: 'C', minWidth: '90', columnMaxWidth: '90' }))).toEqual({ min: 90, max: 90 });
    expect(isFixedWidthRange({ min: 90, max: 90 })).toBe(true);
  });

  it('未声明的列保持原样：不返回宽度、不截断', () => {
    const plain = field({ name: 'Name', typeName: 'String' });
    expect(resolveColumnWidthRange(plain)).toBeNull();
    expect(resolveColumnWidthStyle(plain)).toBeUndefined();
    expect(shouldClampColumn(plain)).toBe(false);
    expect(cellClampStyle(plain)).toEqual({});
  });

  it('只声明下限：按 minmax 自适应且不截断；只声明上限：截断并给出正确宽度', () => {
    const minOnly = field({ name: 'A', minWidth: 140 });
    expect(resolveColumnWidthRange(minOnly)).toEqual({ min: 140, max: UNBOUNDED });
    expect(resolveColumnWidthStyle(minOnly)).toBe('minmax(140px, 100000px)');
    expect(shouldClampColumn(minOnly)).toBe(false);

    const maxOnly = field({ name: 'B', columnMaxWidth: 220 });
    expect(resolveColumnWidthRange(maxOnly)).toEqual({ min: 1, max: 220 });
    expect(resolveColumnWidthStyle(maxOnly)).toBe('minmax(1px, 220px)');
    expect(shouldClampColumn(maxOnly)).toBe(true);
    expect(cellClampStyle(maxOnly)).toEqual({ maxWidth: '220px' });
  });

  it('区间写反时按较大值定宽，避免浏览器撑满丢失省略', () => {
    const reversed = field({ name: 'C', minWidth: 260, columnMaxWidth: 180 });
    expect(resolveColumnWidthRange(reversed)).toEqual({ min: 260, max: 260 });
    expect(resolveColumnWidthStyle(reversed)).toBe(260);
    // 固定宽度不再需要截断策略，宽度本身就已夹住
    expect(shouldClampColumn(reversed)).toBe(true);
  });
});
