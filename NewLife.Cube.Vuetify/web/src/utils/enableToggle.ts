/**
 * 列表启用/停用（行内开关与批量启停）的纯逻辑。
 *
 * 只处理字段判定、布尔归一与请求载荷，不依赖 UI 框架，便于单元测试。
 */
import type { DataField } from '@newlifex/cube';
import { findModelKey } from './modelField';

/** 行内开关与批量操作只认可的启停字段名（与 MVC `_List_Data_Item` 的 SetEnable 一致） */
export const ENABLE_FIELD_NAME = 'Enable';

/** 字段是否为布尔类型：优先看 typeName，缺失时退回 UI 控件类型 */
function isBooleanField(field: DataField): boolean {
  const type = (field.typeName ?? '').trim().toLowerCase();
  if (type === 'boolean' || type === 'bool') return true;
  return type === '' && (field.itemType ?? '').trim().toLowerCase() === 'switch';
}

/**
 * 启停字段：字段名 `Enable` 且为布尔类型。
 *
 * 其它布尔列（是否推荐、是否显示等）不出现行内开关，也不触发批量启停按钮。
 * @param fields 列表字段元数据
 * @returns 命中的字段；没有时返回 undefined
 */
export function resolveEnableField(fields: DataField[] | null | undefined): DataField | undefined {
  return (fields ?? []).find(
    (field) => (field.name ?? '').toLowerCase() === ENABLE_FIELD_NAME.toLowerCase() && isBooleanField(field),
  );
}

/**
 * 布尔值归一：兼容 true/false、数字 0/1 与字符串 'true'/'1' 等后端外形。
 * @param value 原始值
 * @returns 归一后的布尔值
 */
export function normalizeBool(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const text = value.trim().toLowerCase();
    return text === 'true' || text === '1';
  }
  return false;
}

/** 从行数据按大小写不敏感方式读取主键（保留原始类型供请求体回传） */
export function readKey(row: Record<string, unknown> | null | undefined, keyName: string): unknown {
  if (!row || !keyName) return undefined;
  const key = findModelKey(row, keyName) ?? keyName;
  return row[key];
}

/**
 * 逗号串过滤：剔除空串与重复值，保持原顺序。
 * @param keys 主键集合
 * @returns 可安全提交的主键文本
 */
export function joinKeys(keys: Array<string | number | null | undefined>): string {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of keys) {
    if (item === null || item === undefined) continue;
    const text = String(item).trim();
    if (!text || seen.has(text)) continue;
    seen.add(text);
    result.push(text);
  }
  return result.join(',');
}
