/**
 * 新增表单的查询参数预填（SPA-63r）。
 *
 * 下钻场景：从租户列表进入「租户关系」新增页时带 `?tenantId=5`，新增表单应当把租户编号预填好，
 * 用户只需选择用户。规则与基准实现一致：
 * - 只取当前表单里真实存在的字段（按名字大小写不敏感匹配），URL 上多余参数不进入模型；
 * - 数组值取逗号串（后端多选过滤的约定），空串 / 空值跳过；
 * - 只作用于"新增"，编辑表单以详情接口为准，不被 URL 覆盖。
 */

/** 表单模型里的实际键名：先精确匹配，再大小写不敏感匹配 */
function fieldKey(fields: string[], name: string): string | undefined {
  if (fields.includes(name)) return name;
  const lower = name.toLowerCase();
  return fields.find((key) => key.toLowerCase() === lower);
}

/**
 * 计算预填补丁。
 *
 * @param fields 表单字段名列表
 * @param query 路由查询参数
 * @returns 需要合并进模型的补丁；无可预填值时为空对象
 */
export function buildQueryDefaults(
  fields: string[],
  query: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  if (!query) return patch;
  const keys = fields.filter(Boolean);

  for (const [param, raw] of Object.entries(query)) {
    const value = Array.isArray(raw) ? raw.filter((item) => item !== null && item !== undefined).join(',') : raw;
    if (value === undefined || value === null || value === '') continue;

    // URL 参数名与字段名大小写不敏感对齐（`tenantId` ↔ `TenantId`）
    const key = fieldKey(keys, param);
    if (!key) continue;
    patch[key] = typeof value === 'string' ? value.trim() : value;
  }
  return patch;
}

/**
 * 是否应预填：只有新增表单才从 URL 取初值。
 *
 * @param editing 是否编辑
 * @param hasQuery 是否存在查询参数
 * @returns 是否应用预填
 */
export function shouldApplyQueryDefaults(editing: boolean, hasQuery: boolean): boolean {
  return !editing && hasQuery;
}
