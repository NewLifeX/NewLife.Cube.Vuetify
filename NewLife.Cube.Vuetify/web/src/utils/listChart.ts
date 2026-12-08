/**
 * 列表页图表入口（SPA-30r）。
 *
 * 后台的 `/charts` 接口只有少部分列表页实现，若每个列表都放一个「图表」按钮，
 * 绝大多数页面会在点击后才提示"暂无图表"。做法与基准页一致：
 * 挂载时探测一次 `{prefix}/charts`，只有返回非空数组时才显示按钮，探测失败则不显示。
 *
 * 另有两个与渲染相关的纯逻辑：
 * - 图表 option 归一（兼容 `{ data: option }` 包装与直接 option）；
 * - 地图系列的空数据判定（全 0 等价于没有分布）。
 */
import { normalizeMapOption } from '@/utils/chinaMap';

/** 图表 option（后端返回的 ECharts option） */
export type ChartOption = Record<string, unknown>;

/** 探测结果 */
export interface ChartProbeResult {
  /** 是否有图表可展示 */
  available: boolean;
  /** 归一后的图表列表（探测成功时保留，省得点开再请求一次） */
  charts: ChartOption[];
}

/** 对象取值：先精确匹配，再大小写不敏感匹配 */
export function readOwn<T = unknown>(source: Record<string, unknown> | null | undefined, name: string): T | undefined {
  if (!source || !name) return undefined;
  if (Object.prototype.hasOwnProperty.call(source, name)) return source[name] as T;
  const hit = Object.keys(source).find((key) => key.toLowerCase() === name.toLowerCase());
  return hit === undefined ? undefined : (source[hit] as T);
}

/** 单据列表接口前缀：`/Admin/Tenant` → `/api/Admin/Tenant`，`/admin/tenant` → `/api/Admin/Tenant` */
export function chartApiPrefix(typePath: string): string {
  const parts = (typePath ?? '')
    .replace(/^\/+/, '')
    .split('/')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1));
  return `/api/${parts.join('/')}`;
}

/** 图表接口地址 */
export function chartApiUrl(typePath: string): string {
  return `${chartApiPrefix(typePath)}/charts`;
}

/**
 * 解包图表响应：兼容 `{ code, data: [...] }`、`{ data: { charts: [...] } }` 与直接数组。
 *
 * @param body 响应体
 * @returns option 列表
 */
export function normalizeChartList(body: unknown): ChartOption[] {
  const asList = (value: unknown): ChartOption[] => {
    if (Array.isArray(value)) return value as ChartOption[];
    if (value && typeof value === 'object') {
      const charts = (value as { charts?: unknown }).charts;
      if (Array.isArray(charts)) return charts as ChartOption[];
    }
    return [];
  };
  const direct = asList(body);
  if (direct.length) return direct;
  return asList((body as { data?: unknown } | null | undefined)?.data);
}

/**
 * 探测结果：空数组 / 解析失败一律视为"没有图表"。
 *
 * @param body 响应体
 * @returns 是否有图表 + 归一后的列表
 */
export function toChartProbeResult(body: unknown): ChartProbeResult {
  const charts = normalizeChartList(body);
  return { available: charts.length > 0, charts };
}

/**
 * 单个图表是否可渲染：必须有 `series` 数组（图表项本身就是 ECharts option）。
 *
 * @param chart 图表项
 * @returns 是否可渲染
 */
export function isRenderableChart(chart: ChartOption | null | undefined): chart is ChartOption {
  return !!chart && Array.isArray((chart as { series?: unknown }).series);
}

/** 是否含地图系列（`series.type=map`），需要先注册离线地图 */
export function hasMapSeries(chart: ChartOption | null | undefined): boolean {
  const series = (chart as { series?: unknown } | null | undefined)?.series;
  if (!Array.isArray(series)) return false;
  return series.some((one) => {
    const type = readOwn<unknown>(one as Record<string, unknown>, 'type');
    return String(type ?? '').toLowerCase() === 'map';
  });
}

/** 图表列表是否含任一地图图表 */
export function chartsNeedMap(charts: ChartOption[]): boolean {
  return charts.some((chart) => hasMapSeries(chart));
}

/**
 * 准备渲染用的 option：地图系列补齐 `geo` 与省份简称，其它原样返回。
 *
 * @param chart 图表项
 * @returns 可直接交给 ECharts 的 option
 */
export function prepareChartOption(chart: ChartOption): ChartOption {
  return normalizeMapOption(chart);
}
