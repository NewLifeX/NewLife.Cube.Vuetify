import { describe, expect, it } from 'vitest';
import { describeError, errorMessage, fieldErrorMap, httpStatusText, isInternalUrl, isRateLimited } from '@/utils/errors';
import { DEFAULT_MAX_MB, extensionOf, formatFileSize, validateUpload } from '@/utils/upload';

describe('错误归一化（J-03）', () => {
  it('识别 403 与 429 并保留 Retry-After', () => {
    const forbidden = describeError({ response: { status: 403, data: { message: 'nope' } } });
    expect(forbidden.status).toBe(403);
    expect(forbidden.detail).toBe('nope');

    const limited = describeError({ response: { status: 429, headers: { 'retry-after': '30' }, data: {} } });
    expect(limited.retryAfter).toBe(30);
    expect(isRateLimited({ response: { status: 429 } })).toBe(true);
    expect(isRateLimited({ response: { status: 500 } })).toBe(false);
  });

  it('限流文案带等待秒数', () => {
    const info = errorMessage({ response: { status: 429, headers: { 'retry-after': '5' }, data: {} } });
    expect(info.detail).toContain('5');
  });

  it('网络错误单独标记', () => {
    const info = describeError({ code: 'ERR_NETWORK', message: 'Network Error' });
    expect(info.isNetwork).toBe(true);
  });

  it('ApiError 的 fieldErrors 转为字段映射', () => {
    const error = { code: 400, message: 'bad', fieldErrors: [{ field: 'name', message: '必填' }] };
    expect(fieldErrorMap(error).name).toBe('必填');
  });

  it('状态码标题与站内地址判断', () => {
    expect(httpStatusText(404)).toBeTruthy();
    expect(isInternalUrl('/notify')).toBe(true);
    expect(isInternalUrl('//evil.com')).toBe(false);
    expect(isInternalUrl('https://evil.com')).toBe(false);
  });
});

describe('上传校验（J-04）', () => {
  function fileOf(name: string, size: number, type = '') {
    return { name, size, type } as File;
  }

  it('超过上限被拦截', () => {
    const check = validateUpload(fileOf('a.png', (DEFAULT_MAX_MB + 1) * 1024 * 1024), { maxMb: DEFAULT_MAX_MB });
    expect(check.ok).toBe(false);
    expect(check.message).toContain(String(DEFAULT_MAX_MB));
  });

  it('扩展名白名单匹配 image/*', () => {
    expect(validateUpload(fileOf('a.png', 10, 'image/png'), { accept: 'image/*' }).ok).toBe(true);
    expect(validateUpload(fileOf('a.exe', 10, 'application/octet-stream'), { accept: 'image/*' }).ok).toBe(false);
    expect(validateUpload(fileOf('a.csv', 10, 'text/csv'), { accept: '.csv' }).ok).toBe(true);
  });

  it('空文件与辅助函数', () => {
    expect(validateUpload(null).ok).toBe(false);
    expect(extensionOf('a.b.ZIP')).toBe('.zip');
    expect(formatFileSize(2048)).toBe('2.0 KB');
    expect(formatFileSize(0)).toBe('—');
  });
});
