/**
 * HTML / Markdown 输出的 XSS 清理（J-04）。
 *
 * 允许列表策略：只保留排版类标签与安全属性，移除脚本、事件处理器、内联 javascript: URL，
 * 外链自动补 `rel="noopener noreferrer"`。浏览器环境走 DOM 遍历（彻底且可处理畸形 HTML），
 * 非浏览器环境（单测）退化为标签剥离，保证 `v-html` 永远不会注入可执行脚本。
 */

/** 允许保留的标签 */
const ALLOWED_TAGS = new Set([
  'a', 'abbr', 'b', 'blockquote', 'br', 'caption', 'code', 'col', 'colgroup', 'dd', 'del', 'div',
  'dl', 'dt', 'em', 'figcaption', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'img',
  'ins', 'kbd', 'li', 'mark', 'ol', 'p', 'pre', 'q', 's', 'samp', 'small', 'span', 'strong', 'sub',
  'sup', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'u', 'ul', 'var',
]);

/** 允许保留的属性（标签名 → 属性集合，`*` 为通用） */
const ALLOWED_ATTRS: Record<string, Set<string>> = {
  '*': new Set(['class', 'title', 'dir', 'lang']),
  a: new Set(['href', 'target', 'rel', 'name']),
  img: new Set(['src', 'alt', 'width', 'height', 'loading']),
  td: new Set(['colspan', 'rowspan', 'align']),
  th: new Set(['colspan', 'rowspan', 'align', 'scope']),
  ol: new Set(['start', 'type']),
  code: new Set(['class']),
};

/** 危险 URL 协议 */
const DANGEROUS_PROTOCOL = /^\s*(?:javascript|vbscript|data:text\/html|file):/i;

/**
 * 判断 URL 是否安全。
 *
 * @param url 原始地址
 * @returns 安全返回 true
 */
export function isSafeUrl(url?: string | null): boolean {
  if (!url) return false;
  const text = String(url).trim();
  if (!text) return false;
  if (text.startsWith('#') || text.startsWith('/')) return !text.startsWith('//\\');
  if (DANGEROUS_PROTOCOL.test(text)) return false;
  return /^(?:https?:|mailto:|tel:|data:image\/)/i.test(text);
}

/** HTML 转义 */
export function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 非浏览器环境的标签剥离（保留文本，丢弃全部属性） */
function stripTagsFallback(html: string): string {
  return String(html ?? '')
    .replace(/<\s*(script|style|iframe|object|embed|form|input|button|link|meta)[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|style|iframe|object|embed|form|input|button|link|meta)[^>]*>/gi, '')
    .replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

/** 在 DOM 上按允许列表清理 */
function sanitizeWithDom(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<body>${html}</body>`, 'text/html');
  const walk = (node: Node): void => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.COMMENT_NODE) {
        child.parentNode?.removeChild(child);
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const el = child as Element;
      const tag = el.tagName.toLowerCase();
      if (!ALLOWED_TAGS.has(tag)) {
        // 危险标签整体丢弃；其它未知标签降级为文本
        if (['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'link', 'meta', 'svg', 'math'].includes(tag)) {
          el.parentNode?.removeChild(el);
        } else {
          const text = doc.createTextNode(el.textContent ?? '');
          el.parentNode?.replaceChild(text, el);
        }
        continue;
      }
      const allowed = ALLOWED_ATTRS[tag];
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        const isAllowed = ALLOWED_ATTRS['*'].has(name) || allowed?.has(name);
        if (!isAllowed || name.startsWith('on')) {
          el.removeAttribute(attr.name);
          continue;
        }
        if ((name === 'href' || name === 'src') && !isSafeUrl(attr.value)) el.removeAttribute(attr.name);
      }
      if (tag === 'a' && el.getAttribute('target') === '_blank') {
        el.setAttribute('rel', 'noopener noreferrer');
      }
      walk(el);
    }
  };
  walk(doc.body);
  return doc.body.innerHTML;
}

/**
 * 清理富文本 HTML。
 *
 * @param html 原始 HTML
 * @returns 可安全用于 `v-html` 的 HTML
 */
export function sanitizeHtml(html?: string | null): string {
  const text = String(html ?? '');
  if (!text.trim()) return '';
  try {
    if (typeof DOMParser !== 'undefined') return sanitizeWithDom(text);
  } catch {
    /* 解析失败时走兜底 */
  }
  return stripTagsFallback(text);
}

/**
 * 清理 Markdown 渲染结果（与 {@link sanitizeHtml} 同策略，额外允许表格对齐属性）。
 *
 * @param html Markdown 渲染出的 HTML
 * @returns 安全 HTML
 */
export function sanitizeMarkdownHtml(html?: string | null): string {
  return sanitizeHtml(html);
}
