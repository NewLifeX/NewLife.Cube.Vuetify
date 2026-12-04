/**
 * 自定义渲染器注册表（C-13）。
 *
 * 后端可在字段上声明 `view`（对应控制器 `View/ItemView/GroupView`），页面元数据可在
 * 顶层声明 `view` + `props` 指定自定义页面。共享包不解释这些名字，由皮肤按名注册实现：
 *
 * - `registerFieldRenderer(name, fn)`：单元格渲染器；
 * - `registerPageRenderer(name, component)`：整页渲染器（M3 自定义页）。
 *
 * 内置几个通用渲染器（link/tag/mono/percent），其余由业务方注册。
 */
import type { Component, VNode } from 'vue';
import { h } from 'vue';
import type { DataField } from '@newlifex/cube';
import { formatFieldValue, rawFieldValue, resolveFieldLink } from '@/utils/format';

/** 字段渲染器上下文 */
export interface FieldRenderContext {
  /** 字段元数据 */
  field: DataField;
  /** 当前行/模型 */
  record: Record<string, unknown>;
  /** 格式化后的文本 */
  text: string;
  /** 原始值 */
  value: unknown;
}

/** 字段渲染器 */
export type FieldRenderer = (ctx: FieldRenderContext) => VNode | string | null;

const fieldRenderers = new Map<string, FieldRenderer>();
const pageRenderers = new Map<string, Component>();

/**
 * 注册字段渲染器（同名覆盖）。
 *
 * @param name 渲染器名（与 `field.view` 对应）
 * @param renderer 渲染函数
 */
export function registerFieldRenderer(name: string, renderer: FieldRenderer): void {
  if (!name) return;
  fieldRenderers.set(name.toLowerCase(), renderer);
}

/**
 * 注册整页渲染器（M3 自定义页）。
 *
 * @param name 渲染器名（与页面元数据 `view` 对应）
 * @param component Vue 组件
 */
export function registerPageRenderer(name: string, component: Component): void {
  if (!name) return;
  pageRenderers.set(name.toLowerCase(), component);
}

/** 取整页渲染器 */
export function getPageRenderer(name?: string | null): Component | null {
  if (!name) return null;
  return pageRenderers.get(name.toLowerCase()) ?? null;
}

/** 取字段渲染器 */
export function getFieldRenderer(name?: string | null): FieldRenderer | null {
  if (!name) return null;
  return fieldRenderers.get(name.toLowerCase()) ?? null;
}

/** 清空注册表（单测用） */
export function clearRenderers(): void {
  fieldRenderers.clear();
  pageRenderers.clear();
}

// ── 内置渲染器 ──

registerFieldRenderer('mono', ({ text }) => (text ? h('span', { class: 'cube-mono' }, text) : null));

registerFieldRenderer('tag', ({ text }) =>
  text ? h('span', { class: 'v-chip v-chip--density-default v-chip--size-small v-chip--variant-tonal' }, text) : null,
);

registerFieldRenderer('percent', ({ field, value }) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return formatFieldValue(field, value) || null;
  return h('span', { class: 'cube-tabular' }, `${number.toFixed(Number(field.scale ?? 0))}%`);
});

registerFieldRenderer('link', ({ field, record, text }) => {
  const link = resolveFieldLink(field, record);
  if (!link) return text || null;
  return h(
    'a',
    { class: 'cell-link', href: link.href, target: link.target, rel: link.target === '_blank' ? 'noopener noreferrer' : undefined },
    link.text || link.href,
  );
});

/** 渲染单元格：优先自定义渲染器，其次返回 null 交给默认逻辑 */
export function renderFieldCell(field: DataField, record: Record<string, unknown>): VNode | string | null {
  const renderer = getFieldRenderer(field.view);
  if (!renderer) return null;
  const value = rawFieldValue(record, field);
  return renderer({ field, record, value, text: formatFieldValue(field, value) });
}
