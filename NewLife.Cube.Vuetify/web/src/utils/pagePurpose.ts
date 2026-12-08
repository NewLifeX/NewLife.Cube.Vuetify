/**
 * 按用途设计页面（SPA-66r）。
 *
 * 面向特定数据的页面不做"千篇一律的增删改查"。本文件只落一条最通用的规则：
 * **审计/日志类列表按审计场景排版**——结论列（成功/失败）醒目前移，详细信息列给足宽度。
 *
 * 判定依据是后端下发的列表字段，而不是写死实体名：
 * - 结论列：布尔字段 `Success`/`Result`，或名称含 `success`/`result`/`status`/`fail`/`错误`/`结果` 的字段；
 * - 详情列：名称含 `detail`/`message`/`remark`/`content`/`body`/`error`/`desc`/`详情`/`信息`/`原因`/`内容` 的字段。
 *
 * 命中结论列即视为审计场景；随后把结论列提到最前、详情列加宽，其余列顺序与宽度保持不变。
 */
import type { DataField } from '@newlifex/cube';

/** 结论列名称模式 */
const RESULT_PATTERN = /(success|result|status|fail|errorcode|结论|结果|成功|失败)/i;

/** 详细信息列名称模式 */
const DETAIL_PATTERN = /(detail|message|msg|remark|content|body|error|desc|inner|详情|信息|描述|原因|内容|异常)/i;

/** 名称是否命中模式（字段名或显示名任一命中即可） */
function matchPattern(field: DataField, pattern: RegExp): boolean {
  const name = (field.name ?? '').trim();
  const label = (field.displayName || field.header || '').trim();
  return pattern.test(name) || pattern.test(label);
}

/** 是否结论列（成功/失败） */
export function isAuditResultField(field: DataField): boolean {
  // 布尔类型且名称相关，或任何名称命中结论模式（后端把 Success 列显示名改成 Result）
  const type = (field.typeName ?? '').trim().toLowerCase();
  if (type === 'boolean' && matchPattern(field, /(success|result|status|fail|结论|结果|成功|失败)/i)) return true;
  return matchPattern(field, RESULT_PATTERN) && !matchPattern(field, /(createtime|time|date)/i);
}

/** 是否详细信息列（给足宽度） */
export function isAuditDetailField(field: DataField): boolean {
  return matchPattern(field, DETAIL_PATTERN);
}

/**
 * 是否按审计场景排版。
 *
 * @param fields 列表字段元数据
 * @returns 存在结论列时返回 true
 */
export function isAuditList(fields: DataField[]): boolean {
  return fields.some(isAuditResultField);
}

/** 详情列最小宽度（像素）：审计页的详细信息要能读到完整原因 */
export const AUDIT_DETAIL_MIN_WIDTH = 320;

/** 详情列最大宽度（像素）：再长就省略，悬浮看全文 */
export const AUDIT_DETAIL_MAX_WIDTH = 640;

/**
 * 计算审计排版的列顺序。
 *
 * 结论列提到最前（先看结论再看细节），其它列保持原有相对顺序。
 *
 * @param fields 列表字段元数据
 * @returns 重排后的字段列表；非审计页原样返回
 */
export function auditFieldOrder(fields: DataField[]): DataField[] {
  if (!isAuditList(fields)) return fields;
  const results = fields.filter(isAuditResultField);
  const rest = fields.filter((field) => !isAuditResultField(field));
  return [...results, ...rest];
}

/**
 * 审计列宽：详情列给足宽度并允许在区间内撑开；其它列返回 undefined（沿用原列宽规范）。
 *
 * @param field 字段元数据
 * @param audit 是否审计页
 * @returns 列宽；不需要特殊处理时返回 undefined
 */
export function auditColumnWidth(field: DataField, audit: boolean): { min: number; max: number } | undefined {
  if (!audit || !isAuditDetailField(field)) return undefined;
  // 已经声明了列宽区间的列尊重后端声明
  const record = field as unknown as Record<string, unknown>;
  if (record.minWidth || record.MinWidth || record.columnMaxWidth || record.ColumnMaxWidth) return undefined;
  return { min: AUDIT_DETAIL_MIN_WIDTH, max: AUDIT_DETAIL_MAX_WIDTH };
}
