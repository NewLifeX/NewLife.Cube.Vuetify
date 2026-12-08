/**
 * Cron 表达式（六段：秒 分 时 日 月 周）的解析、归一与人话预览（SPA-34r）。
 *
 * 拆分规则与"人话"文案在纯逻辑层实现，组件只管渲染（四段/六段输入、模板按钮、预览）。
 * 后端在提交前会把星期英文缩写归一为数字（`MON` → `1`），前端提前归一保证预览与提交一致；
 * 段数不足时给出提示，不把半截表达式当成合法值。
 */
import { t } from '@/i18n';

/** 六段名称，顺序与表达式一致 */
export const CRON_SEGMENTS = ['second', 'minute', 'hour', 'day', 'month', 'week'] as const;

/** 段名 */
export type CronSegment = (typeof CRON_SEGMENTS)[number];

/** 每段的取值范围提示 */
export const CRON_RANGES: Record<CronSegment, string> = {
  second: '0-59',
  minute: '0-59',
  hour: '0-23',
  day: '1-31',
  month: '1-12',
  week: '0-6',
};

/** 星期英文缩写 → 数字（周日为 0 / 7 都可，这里按 0） */
export const CRON_WEEK_MAP: Record<string, string> = {
  SUN: '0',
  MON: '1',
  TUE: '2',
  WED: '3',
  THU: '4',
  FRI: '5',
  SAT: '6',
};

/** 英文月份缩写 → 数字（兼容 Quartz 风格的 `JAN`） */
const CRON_MONTH_MAP: Record<string, string> = {
  JAN: '1',
  FEB: '2',
  MAR: '3',
  APR: '4',
  MAY: '5',
  JUN: '6',
  JUL: '7',
  AUG: '8',
  SEP: '9',
  OCT: '10',
  NOV: '11',
  DEC: '12',
};

/** 常用模板：`key` 为词表键，`value` 为六段表达式 */
export const CRON_PRESETS: Array<{ key: string; value: string }> = [
  { key: '每分钟', value: '* * * * * *' },
  { key: '每 5 分钟', value: '0 */5 * * * *' },
  { key: '每小时', value: '0 0 * * * *' },
  { key: '每天 9 点', value: '0 0 9 * * *' },
  { key: '工作日 9 点', value: '0 0 9 ? * 1-5' },
  { key: '每周一 9 点', value: '0 0 9 ? * 1' },
  { key: '每月 1 日零点', value: '0 0 0 1 * *' },
];

/** 把表达式拆成六段：不足补 `*`，多余忽略 */
export function splitCron(expression: string | null | undefined): string[] {
  const parts = (expression ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return CRON_SEGMENTS.map((_, index) => parts[index] ?? '*');
}

/**
 * 归一表达式中的英文缩写：星期段只认 `MON` 等，月份段只认 `JAN` 等。
 *
 * 只替换该段内的字母 token，`*`、数字、区间与步进原样保留。
 *
 * @param expression 原始表达式
 * @returns 归一后的表达式（空白折叠成单空格）
 */
export function normalizeCron(expression: string | null | undefined): string {
  const parts = (expression ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return parts
    .map((part, index) => {
      if (index === 5) return part.replace(/[A-Za-z]+/g, (word) => CRON_WEEK_MAP[word.toUpperCase()] ?? word);
      if (index === 4) return part.replace(/[A-Za-z]+/g, (word) => CRON_MONTH_MAP[word.toUpperCase()] ?? word);
      return part;
    })
    .join(' ');
}

/** 段数 */
export function cronSegmentCount(expression: string | null | undefined): number {
  return (expression ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

/**
 * 是否完整的六段表达式。
 *
 * @param expression 表达式
 * @returns 段数恰为 6 时返回 true
 */
export function isCompleteCron(expression: string | null | undefined): boolean {
  return cronSegmentCount(expression) === 6;
}

/**
 * 段数不足的提示文案；完整时返回空串。
 *
 * @param expression 表达式
 * @returns 提示文案（已走词表）
 */
export function cronIncompleteHint(expression: string | null | undefined): string {
  const count = cronSegmentCount(expression);
  if (count === 6) return '';
  if (count === 0) return t('请输入六段 Cron 表达式（秒 分 时 日 月 周）');
  return t('Cron 表达式需要六段（当前 {count} 段）', { count });
}

/** 星期数字 → 词表键 */
const WEEK_LABEL_KEYS: Record<string, string> = {
  '0': '周日',
  '7': '周日',
  '1': '周一',
  '2': '周二',
  '3': '周三',
  '4': '周四',
  '5': '周五',
  '6': '周六',
};

/** 段名 → 词表单位（用于"每{单位}"） */
const UNIT_KEYS: Record<CronSegment, string> = {
  second: '秒',
  minute: '分钟',
  hour: '小时',
  day: '号',
  month: '月',
  week: '周',
};

/** 数字前补零（仅用于 转成两位数） */
function pad(value: string): string {
  return /^\d+$/.test(value) ? value.padStart(2, '0') : value;
}

/** 星期取值 → 中文名称 */
export function cronWeekName(value: string): string {
  const key = WEEK_LABEL_KEYS[value.trim()];
  return key ? t(key) : value;
}

/**
 * 把单段翻译成人话：覆盖通配、任意、步进、区间、枚举与单值。
 *
 * @param segment 段名
 * @param value 段值（已归一，不含英文缩写）
 * @returns 人话片段
 */
export function describeCronSegment(segment: CronSegment, value: string): string {
  const raw = (value ?? '').trim() || '*';

  if (segment === 'week' && (raw === '?' || raw === '*')) return t('每周任意一天');
  if (raw === '*' || raw === '?') return t('每{unit}', { unit: t(UNIT_KEYS[segment]) });

  const step = /^\*\/(\d+)$/.exec(raw);
  if (step) return t('每 {step} {unit}', { step: step[1], unit: t(UNIT_KEYS[segment]) });

  const range = /^(\S+)-(\S+)$/.exec(raw);
  if (range) {
    const from = segment === 'week' ? cronWeekName(range[1]) : range[1];
    const to = segment === 'week' ? cronWeekName(range[2]) : range[2];
    return t('从 {from} 到 {to}', { from, to });
  }

  const list = raw.split(',');
  if (list.length > 1) {
    const names = list.map((item) =>
      segment === 'week' ? cronWeekName(item) : segment === 'hour' || segment === 'minute' || segment === 'second' ? pad(item) : item,
    );
    return names.join(t('、'));
  }

  if (segment === 'week') return cronWeekName(raw);
  if (segment === 'month') return t('{value} 月', { value: raw });
  if (segment === 'day') return t('{value} 号', { value: raw });
  if (segment === 'hour') return t('{value} 点', { value: pad(raw) });
  return t('{value} 分', { value: pad(raw) });
}

/**
 * 整条表达式的自然语言预览。
 *
 * 表达不完整时返回空串（由调用方展示段数提示），避免把半截表达式描述成可用计划。
 *
 * @param expression 表达式
 * @returns 人话预览
 */
export function describeCron(expression: string | null | undefined): string {
  if (!isCompleteCron(expression)) return '';
  const parts = splitCron(normalizeCron(expression));
  return CRON_SEGMENTS.map((segment, index) => describeCronSegment(segment, parts[index])).join(t('，'));
}
