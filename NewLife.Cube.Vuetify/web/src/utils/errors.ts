/**
 * 统一错误描述与分流（J-03）。
 *
 * 目标：
 * - 401：令牌失效 → 回登录页并保留回跳地址（请求层已触发 `cube:unauthorized`，此处只做文案）；
 * - 403：无权限 → 就地提示，不跳转，避免用户丢失上下文；
 * - 429：限流 → 提示重试等待秒数（`Retry-After` 优先），并禁用提交按钮；
 * - 令牌只走 `Authorization` 头，任何 URL/查询串都不出现令牌（含 SSE）。
 */
import { ApiError } from '@newlifex/cube';
import { t } from '@/i18n';

/** 归一化后的错误信息 */
export interface ErrorInfo {
  /** HTTP 状态码；网络错误为 undefined */
  status?: number;
  /** 业务码（响应信封 code） */
  code?: number;
  /** 面向用户的标题 */
  title: string;
  /** 面向用户的详细说明 */
  detail: string;
  /** 限流建议等待秒数 */
  retryAfter?: number;
  /** 字段级错误 */
  fieldErrors?: Array<{ field: string; message: string }>;
  /** 是否网络层错误 */
  isNetwork: boolean;
  /** 原始异常 */
  raw: unknown;
}

/** 从响应头/响应体解析 Retry-After（秒） */
function parseRetryAfter(value: unknown): number | undefined {
  if (value === null || value === undefined) return undefined;
  const text = String(value).trim();
  if (!text) return undefined;
  const seconds = Number(text);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.round(seconds);
  const date = Date.parse(text);
  if (!Number.isNaN(date)) return Math.max(0, Math.round((date - Date.now()) / 1000));
  return undefined;
}

/** 是否存在响应体（区分网络错误） */
interface AxiosLikeError {
  response?: {
    status?: number;
    headers?: Record<string, unknown>;
    data?: unknown;
  };
  request?: unknown;
  message?: string;
  code?: string;
}

/**
 * 把任意异常归一化为可展示的错误信息。
 *
 * @param error 原始异常（ApiError / axios 错误 / Error / 其它）
 * @param fallbackTitle 未识别异常的兜底标题
 * @returns 归一化结果
 */
export function describeError(error: unknown, fallbackTitle = t('操作失败')): ErrorInfo {
  if (error instanceof ApiError) {
    const body = (error.response ?? {}) as {
      message?: string;
      description?: string;
      data?: { message?: string };
    };
    const message = body.message || (body.data as { message?: string } | undefined)?.message || error.message || '';
    return {
      status: (error.response as { status?: number } | undefined)?.status,
      code: error.code,
      title: fallbackTitle,
      detail: message || fallbackTitle,
      fieldErrors: error.fieldErrors,
      isNetwork: false,
      raw: error,
    };
  }

  const axiosError = error as AxiosLikeError | null;
  const response = axiosError?.response;
  if (response) {
    const status = response.status;
    const data = response.data as
      | { code?: number; message?: string; description?: string; error?: string; retryAfter?: number }
      | undefined;
    const retryAfter =
      parseRetryAfter(response.headers?.['retry-after'] ?? response.headers?.['Retry-After']) ??
      parseRetryAfter(data?.retryAfter);
    const detail =
      data?.message ||
      data?.description ||
      data?.error ||
      (status ? httpStatusText(status) : '') ||
      fallbackTitle;
    return {
      status,
      code: data?.code,
      title: status ? httpStatusText(status) : fallbackTitle,
      detail,
      retryAfter,
      isNetwork: false,
      raw: error,
    };
  }

  if (axiosError && (axiosError.code === 'ERR_NETWORK' || axiosError.request)) {
    return {
      title: t('网络连接已断开，请检查网络后重试'),
      detail: axiosError.message ?? '',
      isNetwork: true,
      raw: error,
    };
  }

  const message = error instanceof Error ? error.message : String(error ?? '');
  const fieldErrors = (error as { fieldErrors?: Array<{ field: string; message: string }> } | null)?.fieldErrors;
  return {
    title: fallbackTitle,
    detail: message || fallbackTitle,
    fieldErrors: Array.isArray(fieldErrors) ? fieldErrors : undefined,
    isNetwork: false,
    raw: error,
  };
}

/** HTTP 状态码 → 标题 */
export function httpStatusText(status: number): string {
  if (status === 400) return t('请求参数有误');
  if (status === 401) return t('登录状态已过期，请重新登录');
  if (status === 403) return t('无权访问该资源');
  if (status === 404) return t('页面不存在');
  if (status === 409) return t('数据冲突，请刷新后重试');
  if (status === 429) return t('请求过于频繁');
  if (status >= 500) return t('服务异常');
  return t('请求被拒绝');
}

/** 是否为限流错误 */
export function isRateLimited(error: unknown): boolean {
  const info = describeError(error);
  return info.status === 429 || info.code === 429;
}

/**
 * 生成面向用户的展示文案：限流附加等待时间。
 *
 * @param error 原始异常
 * @param fallback 兜底标题
 * @returns `{ title, detail }`
 */
export function errorMessage(error: unknown, fallback = t('操作失败')): { title: string; detail: string } {
  const info = describeError(error, fallback);
  if (info.status === 429 || info.code === 429) {
    const seconds = info.retryAfter ?? 60;
    return {
      title: t('请求过于频繁'),
      detail: t('操作过于频繁，请 {seconds} 秒后重试', { seconds }),
    };
  }
  return { title: info.title, detail: info.detail };
}

/**
 * 只读字段错误（后端 400 带 fieldErrors）转为字段名 → 文案映射。
 *
 * @param error 原始异常
 * @returns 字段错误映射；无字段错误返回空对象
 */
export function fieldErrorMap(error: unknown): Record<string, string> {
  const info = describeError(error);
  const map: Record<string, string> = {};
  for (const item of info.fieldErrors ?? []) {
    if (item?.field) map[item.field] = item.message;
  }
  return map;
}

/** 仅允许站内相对地址跳转（防 open redirect） */
export function isInternalUrl(url?: string): boolean {
  if (!url) return false;
  const text = String(url).trim();
  return text.startsWith('/') && !text.startsWith('//');
}
