/**
 * 表单提交与校验。
 *
 * 提交时只回传表单字段（避免把列表行的冗余键写回后端），并按字段类型归一化。
 * 校验覆盖：必填（含 requiredWhen）、长度上限、邮箱/手机/网址格式、数值与 JSON 合法性。
 */
import type { DataField, FieldError } from '@newlifex/cube';
import { resolveModelKey, resolveWidget } from '@newlifex/cube';
import { t } from '@/i18n';
import { isMappedUserField, isUserField } from '@/utils/search';

/** 数值类型名（小写） */
const NUMERIC_TYPES = new Set([
  'int16', 'int32', 'int64', 'uint16', 'uint32', 'uint64', 'byte', 'sbyte', 'single', 'double', 'decimal', 'float',
]);

/** 多值拆分（与 format.splitMultiValue 同口径，避免表单模块依赖展示模块） */
function splitMulti(value: unknown): string[] {
  if (value === null || value === undefined || value === '') return [];
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  const text = String(value).trim();
  if (!text) return [];
  if (text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
    } catch {
      /* 按逗号串处理 */
    }
  }
  return text.split(',').map((item) => item.trim()).filter(Boolean);
}

/** 空值判定（与共享包 isBlankValue 同口径，含空数组） */
export function isBlank(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/** 字段是否必填：模型级 requiredWhen 优先，其次静态 required */
export function isFieldRequired(field: DataField, model?: Record<string, unknown>): boolean {
  if (field.requiredWhen && model) return !!field.requiredWhen(model);
  return !!field.required;
}

/** 用户字段空值：0/空/非法编号视为未选择，避免必填关联被 0 绕过 */
export function isUserValueBlank(field: DataField, value: unknown): boolean {
  if (!isUserField(field)) return false;
  if (value === null || value === undefined) return true;
  if (typeof value === 'string' && value.trim() === '') return true;
  const id = Number(value);
  return !Number.isFinite(id) || id <= 0;
}

/** 用户字段的清空哨兵；0 是既有“无关联”值，不算用户清空动作 */
export function isUserClearValue(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
}

/** 用户字段是否处于“未关联”状态（空值或 0），用于精确恢复原始值 */
export function isUserUnassociatedValue(value: unknown): boolean {
  if (isUserClearValue(value)) return true;
  const id = Number(value);
  return Number.isFinite(id) && id === 0;
}

/**
 * 用户字段是否被实际清空：当前为空，且与打开表单/加载配置时的基线不同。
 *
 * @param field 字段元数据
 * @param model 当前模型
 * @param baseline 初始模型；为空时无法区分初始空值与清空动作，按清空处理
 * @returns 是否发生用户清空
 */
export function isExplicitUserClear(
  field: DataField,
  model: Record<string, unknown>,
  baseline?: Record<string, unknown> | null,
): boolean {
  if (!isUserField(field)) return false;
  const key = resolveModelKey(field, model);
  if (!Object.prototype.hasOwnProperty.call(model, key)) return false;
  const value = model[key];
  if (!isUserClearValue(value)) return false;
  if (!baseline) return true;

  const baseKey = resolveModelKey(field, baseline);
  // 原始未关联（缺失/空/0）：清空是恢复原状，不按“删除关联”处理
  if (!Object.prototype.hasOwnProperty.call(baseline, baseKey)) return false;
  return !isUserUnassociatedValue(baseline[baseKey]);
}

/**
 * 用户字段是否应恢复为打开时的原始未关联值。
 *
 * @param field 字段元数据
 * @param model 当前模型
 * @param baseline 初始模型
 * @returns restore=true 时 value 为需要精确写回的原值（undefined 表示原键不存在）
 */
export function resolveRestoredUserValue(
  field: DataField,
  model: Record<string, unknown>,
  baseline?: Record<string, unknown> | null,
): { restore: boolean; value?: unknown } {
  if (!isUserField(field) || !baseline) return { restore: false };
  const key = resolveModelKey(field, model);
  if (!Object.prototype.hasOwnProperty.call(model, key)) return { restore: false };
  if (!isUserClearValue(model[key])) return { restore: false };

  const baseKey = resolveModelKey(field, baseline);
  if (!Object.prototype.hasOwnProperty.call(baseline, baseKey)) return { restore: true, value: undefined };
  if (isUserUnassociatedValue(baseline[baseKey])) return { restore: true, value: baseline[baseKey] };
  return { restore: false };
}

/** 用户值等价判断：空值互等，数字按数值比较，其他按字符串 */
export function sameUserValue(a: unknown, b: unknown): boolean {
  const aClear = isUserClearValue(a);
  const bClear = isUserClearValue(b);
  if (aClear || bClear) return aClear && bClear;
  const an = Number(a);
  const bn = Number(b);
  if (Number.isFinite(an) && Number.isFinite(bn)) return an === bn;
  return String(a) === String(b);
}

/** 仅按当前值与初始值判断用户是否实际清空关联（初始未关联时属于恢复原状，不报清空） */
export function isExplicitUserValueClear(field: DataField, value: unknown, initialValue: unknown): boolean {
  if (!isUserField(field)) return false;
  if (!isUserClearValue(value)) return false;
  return !isUserUnassociatedValue(initialValue);
}

/** 用户字段相对打开时基线是否发生变化（实体部分 PUT 用于省略未改关联） */
export function isUserFieldChanged(
  field: DataField,
  model: Record<string, unknown>,
  baseline?: Record<string, unknown> | null,
): boolean {
  if (!isUserField(field)) return false;
  if (!baseline) return true;

  const key = resolveModelKey(field, model);
  const present = Object.prototype.hasOwnProperty.call(model, key);
  if (!present) return false;

  const baseKey = resolveModelKey(field, baseline);
  if (!Object.prototype.hasOwnProperty.call(baseline, baseKey)) return !isUserUnassociatedValue(model[key]);
  // 原始未关联与当前未关联视为未改（配置保存时再精确恢复原值）
  if (isUserUnassociatedValue(model[key]) && isUserUnassociatedValue(baseline[baseKey])) return false;
  return !sameUserValue(model[key], baseline[baseKey]);
}

/** 映射用户字段清空错误文案（表单与配置页共用） */
export function mappedUserClearMessage(field: DataField): string {
  const label = field.displayName || field.name;
  return t('无法确定关联键是否可空，不能清空{label}；请重新选择用户或取消修改', { label });
}

/**
 * 配置页保存前的用户字段清空检查。
 *
 * ConfigController 把所有字段的 nullable 都置为 true，ObjectController 又是整对象绑定，
 * 不能据此推断数值关联键能接收 null；因此配置页任何用户字段被实际清空都要明确阻止。
 *
 * @param fields 字段列表
 * @param model 配置模型
 * @param baseline 配置加载时的基线
 * @returns 字段错误列表；空数组表示可以保存
 */
export function validateUnsafeConfigUserClears(
  fields: DataField[],
  model: Record<string, unknown>,
  baseline?: Record<string, unknown> | null,
): FieldError[] {
  const errors: FieldError[] = [];
  for (const field of fields) {
    if (!isFieldVisible(field, model)) continue;
    if (isExplicitUserClear(field, model, baseline)) {
      errors.push({ field: field.name, message: mappedUserClearMessage(field) });
    }
  }
  return errors;
}

/**
 * 构建配置页整对象保存数据。
 *
 * 用户字段恢复原始未关联值（null/空串/0）时精确写回原值；原始为有效关联时清空会报错阻止。
 *
 * @param fields 配置字段
 * @param model 当前模型
 * @param baseline 配置加载基线
 * @returns 保存数据与错误；有错误时 data 为 null
 */
export function buildConfigSubmitData(
  fields: DataField[],
  model: Record<string, unknown>,
  baseline?: Record<string, unknown> | null,
): { data: Record<string, unknown> | null; errors: FieldError[] } {
  const errors = validateUnsafeConfigUserClears(fields, model, baseline);
  if (errors.length) return { data: null, errors };

  const data: Record<string, unknown> = {};
  for (const field of fields) {
    if (!isFieldVisible(field, model)) continue;
    const key = resolveModelKey(field, model);
    if (!(key in model)) continue;
    const submitKey = field.mapField || field.name;
    const restored = resolveRestoredUserValue(field, model, baseline);
    if (restored.restore) {
      if (restored.value !== undefined) data[submitKey] = restored.value;
      continue;
    }
    data[submitKey] = normalizeFieldValue(field, model[key], false);
  }
  return { data, errors: [] };
}

/** 字段是否可见：模型级 visibleWhen 优先 */
export function isFieldVisible(field: DataField, model?: Record<string, unknown>): boolean {
  if (field.visibleWhen && model) return !!field.visibleWhen(model);
  return true;
}

/**
 * 按字段类型归一化提交值。
 *
 * - 数值字段（含数值枚举 / 数值映射键）转 Number；
 * - 多选字段转逗号串；
 * - 布尔字段保持布尔；
 * - 非映射用户字段按自身 nullable/typeName 清空；映射用户字段的关联键可空性未知时返回 undefined，由校验拦截。
 *
 * @param field 字段元数据
 * @param value 表单值
 * @returns 提交值
 */
export function normalizeFieldValue(field: DataField, value: unknown, cleared = false): unknown {
  // 用户字段只提交编号。未清空时保留原始值（含 0/null/空串），避免把未改动值改写。
  // 实际清空时：非映射字段按自身 nullable/typeName 清空；映射字段关联键可空性未知，返回 undefined 交由校验拦截。
  if (isUserField(field)) {
    const id = Number(value);
    if (Number.isFinite(id) && id > 0) return id;
    if (!cleared) return value;
    if (isMappedUserField(field)) return undefined;
    if (field.nullable) return null;
    return NUMERIC_TYPES.has((field.typeName ?? '').trim().toLowerCase()) ? 0 : '';
  }

  if (value === undefined || value === null) return value;
  if (typeof value === 'string' && value.trim() === '') return '';
  if (Array.isArray(value)) return value.map(String).join(',');

  const widget = resolveWidget(field).widget;
  if (widget === 'lovMulti' || widget === 'checkbox') return splitMulti(value).join(',');
  if (widget === 'switch') return value === true || value === 'true' || value === 1 || value === '1';

  const type = (field.typeName ?? '').trim().toLowerCase();
  const dataSource = field.dataSource;
  let numeric = NUMERIC_TYPES.has(type);
  if (!numeric && dataSource && Object.keys(dataSource).length > 0) {
    // 数据源键全为数字时，后端按数值枚举解析
    numeric = Object.keys(dataSource).every((key) => /^-?\d+$/.test(key)) && !['string', 'boolean', 'datetime', 'guid'].includes(type);
  }
  if (!numeric && field.mapField && NUMERIC_TYPES.has((field.mapTypeName ?? '').toLowerCase())) numeric = true;
  if (numeric) {
    const n = Number(value);
    return Number.isNaN(n) ? value : n;
  }
  return typeof value === 'string' ? value.trim() : value;
}

/** 读取表单模型中的字段值（映射字段落到关联键） */
export function fieldFormValue(field: DataField, model: Record<string, unknown>): unknown {
  return model[resolveModelKey(field, model)];
}

/**
 * 构建提交数据：只包含表单字段。
 *
 * @param fields 表单字段
 * @param model 表单模型
 * @param pkField 主键字段名
 * @param isEdit 是否编辑（编辑时补齐主键）
 * @returns 提交数据
 */
export function buildSubmitData(
  fields: DataField[],
  model: Record<string, unknown>,
  pkField: string,
  isEdit: boolean,
  baseline?: Record<string, unknown> | null,
): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const field of fields) {
    const key = resolveModelKey(field, model);
    if (!(key in model)) continue;
    // 映射字段（RoleName → RoleId）提交关联键，后端按关联键落库
    const submitKey = field.mapField || field.name;
    const cleared = isExplicitUserClear(field, model, baseline);
    // 实体部分 PUT：用户关联未改不写入请求，避免覆盖并发更新；其他字段保持原有提交范围
    if (isUserField(field) && !cleared && !isUserFieldChanged(field, model, baseline)) continue;
    const normalized = normalizeFieldValue(field, model[key], cleared);
    // 映射用户字段清空时无法判断关联键可空性，宁可不提交也不猜测
    if (normalized === undefined && isMappedUserField(field)) continue;
    data[submitKey] = normalized;
  }
  if (isEdit) {
    const pkKey = resolveModelKey({ name: pkField }, model);
    const pkValue = model[pkKey] ?? model[pkField] ?? model[pkField.toLowerCase()];
    if (pkValue !== undefined && pkValue !== null && data[pkField] === undefined) data[pkField] = pkValue;
  }
  return data;
}

const MAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MOBILE_PATTERN = /^1[3-9]\d{9}$/;
const URL_PATTERN = /^(https?:\/\/|\/)\S+$/i;

/**
 * 表单校验。
 *
 * @param fields 表单字段
 * @param model 表单模型
 * @returns 字段错误列表；空数组表示通过
 */
export function validateFields(
  fields: DataField[],
  model: Record<string, unknown>,
  baseline?: Record<string, unknown> | null,
): FieldError[] {
  const errors: FieldError[] = [];
  for (const field of fields) {
    if (!isFieldVisible(field, model)) continue;
    const value = fieldFormValue(field, model);
    const label = field.displayName || field.name;
    const blank = isBlank(value) || isUserValueBlank(field, value);

    // 映射用户字段的关联键可空性未知：仅用户实际清空时明确报错并阻止提交，初始空值保持不变
    if (isMappedUserField(field) && isExplicitUserClear(field, model, baseline)) {
      errors.push({ field: field.name, message: mappedUserClearMessage(field) });
      continue;
    }

    if (isFieldRequired(field, model) && blank) {
      errors.push({ field: field.name, message: t('{label}不能为空', { label }) });
      continue;
    }
    if (blank) continue;

    const widget = resolveWidget(field).widget;
    const type = (field.typeName ?? '').toLowerCase();
    if (type === 'string' && field.length && field.length > 0) {
      const length = Array.isArray(value) ? value.join(',').length : String(value).length;
      if (field.length > 0 && length > field.length) {
        errors.push({ field: field.name, message: t('{label}长度不能超过 {max} 个字符', { label, max: field.length }) });
        continue;
      }
    }
    if (widget === 'email' && !MAIL_PATTERN.test(String(value))) {
      errors.push({ field: field.name, message: t('{label}格式不正确', { label }) });
      continue;
    }
    if (widget === 'phone' && !MOBILE_PATTERN.test(String(value))) {
      errors.push({ field: field.name, message: t('{label}格式不正确', { label }) });
      continue;
    }
    if (widget === 'url' && !URL_PATTERN.test(String(value))) {
      errors.push({ field: field.name, message: t('{label}必须是合法网址', { label }) });
      continue;
    }
    if (widget === 'number' || widget === 'mapInput') {
      if (!Number.isFinite(Number(value))) {
        errors.push({ field: field.name, message: t('{label}必须是数字', { label }) });
        continue;
      }
    }
    if (widget === 'json') {
      try {
        JSON.parse(String(value));
      } catch {
        errors.push({ field: field.name, message: t('{label}必须是合法 JSON', { label }) });
      }
    }
  }
  return errors;
}

/** 校验错误 → 单行提示 */
export function formatFieldErrors(errors: FieldError[]): string {
  return errors.map((item) => item.message).join('；');
}
