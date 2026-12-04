/**
 * 上传类型/大小提示（J-04）。
 *
 * 只做前端**提示与拦截**，最终以服务端 `CubeSetting.UploadMaxSize` 与权限为准：
 * 拦截过大的文件可以在上传前省掉一次无谓的网络往返，但服务端仍然必须校验。
 */
import { t } from '@/i18n';

/** 默认上限（MB），与 CubeSetting.UploadMaxSize 默认值保持一致 */
export const DEFAULT_MAX_MB = 100;

/** 图片白名单 */
export const IMAGE_ACCEPT = 'image/png,image/jpeg,image/gif,image/webp,image/svg+xml,image/bmp';

/** 通用附件白名单（提示用） */
export const FILE_ACCEPT =
  'image/*,.pdf,.zip,.gz,.7z,.doc,.docx,.xls,.xlsx,.csv,.json,.xml,.txt,.md,.bak,.log';

/** 校验结果 */
export interface UploadCheck {
  /** 是否通过 */
  ok: boolean;
  /** 未通过时的提示文案 */
  message?: string;
}

/** 取文件扩展名（小写，含点） */
export function extensionOf(name: string): string {
  const text = String(name ?? '');
  const index = text.lastIndexOf('.');
  return index >= 0 ? text.slice(index).toLowerCase() : '';
}

/** 字节数 → 可读大小 */
export function formatFileSize(bytes?: number): string {
  const size = Number(bytes ?? 0);
  if (!Number.isFinite(size) || size <= 0) return '—';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  if (size < 1024 * 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  return `${(size / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/**
 * 上传前校验大小与扩展名。
 *
 * @param file 待上传文件
 * @param options 限制项：`maxMb` 大小上限、`accept` 允许的扩展名/mime（逗号分隔，支持 `image/*`）
 * @returns 校验结果
 */
export function validateUpload(
  file: File | null | undefined,
  options: { maxMb?: number; accept?: string } = {},
): UploadCheck {
  if (!file) return { ok: false, message: t('请选择文件') };
  const maxMb = options.maxMb ?? DEFAULT_MAX_MB;
  if (file.size > maxMb * 1024 * 1024) {
    return { ok: false, message: t('文件大小不能超过 {size} MB', { size: maxMb }) };
  }
  const accept = (options.accept ?? '').trim();
  if (!accept) return { ok: true };

  const ext = extensionOf(file.name);
  const mime = String(file.type ?? '').toLowerCase();
  const rules = accept
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  const matched = rules.some((rule) => {
    if (rule.endsWith('/*')) return mime.startsWith(rule.slice(0, -1));
    if (rule.startsWith('.')) return ext === rule;
    return mime === rule;
  });
  return matched ? { ok: true } : { ok: false, message: t('不支持的文件类型：{ext}', { ext: ext || file.name }) };
}
