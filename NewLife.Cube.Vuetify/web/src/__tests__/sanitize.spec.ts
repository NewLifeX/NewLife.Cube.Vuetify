import { describe, expect, it } from 'vitest';
import { escapeHtml, isSafeUrl, sanitizeHtml, sanitizeMarkdownHtml } from '@/utils/sanitize';

describe('XSS 清理（J-04）', () => {
  it('移除脚本标签与事件处理器', () => {
    const html = '<div onclick="alert(1)">hi<script>alert(1)</script></div>';
    const safe = sanitizeHtml(html);
    expect(safe).not.toContain('<script');
    expect(safe).not.toContain('onclick');
    expect(safe).toContain('hi');
  });

  it('移除 javascript: 链接', () => {
    const safe = sanitizeHtml('<a href="javascript:alert(1)">x</a>');
    expect(safe).not.toContain('javascript:');
  });

  it('保留安全标签与文本', () => {
    const safe = sanitizeMarkdownHtml('<p><strong>粗体</strong> 与 <a href="https://example.com">链接</a></p>');
    expect(safe).toContain('粗体');
    expect(safe).toContain('https://example.com');
  });

  it('空输入返回空串', () => {
    expect(sanitizeHtml('')).toBe('');
    expect(sanitizeHtml(null)).toBe('');
  });

  it('URL 协议白名单', () => {
    expect(isSafeUrl('https://example.com')).toBe(true);
    expect(isSafeUrl('/Admin/User')).toBe(true);
    expect(isSafeUrl('#top')).toBe(true);
    expect(isSafeUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeUrl('data:text/html;base64,xxx')).toBe(false);
    expect(isSafeUrl('')).toBe(false);
  });

  it('HTML 转义覆盖属性与尖括号', () => {
    expect(escapeHtml(`<a b="c">&`)).toBe('&lt;a b=&quot;c&quot;&gt;&amp;');
  });
});
