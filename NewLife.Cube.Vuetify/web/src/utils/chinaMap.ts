/**
 * 离线中国地图（SPA-30r）。
 *
 * 省份名归一与 option 组装已上收到 `@newlifex/cube`，各皮肤同一份口径；本文件只保留
 * Vuetify 宿主相关部分：GeoJSON 从 `src/assets/geo/china.json` 按需动态导入并缓存。
 * **不引用任何在线地图服务**，内网可离线使用。
 */
import { isMapSeries } from '@newlifex/cube';

export {
  CHINA_MAP_NAME,
  PROVINCE_FULL_NAMES,
  toProvinceShortName,
  normalizeProvinceName,
  isMapSeries,
  normalizeMapOption,
  isMapChartEmpty,
} from '@newlifex/cube';

/** 已加载过的地图数据，避免同一会话重复请求 */
let geoCache: unknown = null;

/**
 * 加载离线中国地图 GeoJSON（首次调用时才动态导入）。
 *
 * @returns GeoJSON FeatureCollection
 */
export async function loadChinaGeoJson(): Promise<unknown> {
  if (geoCache) return geoCache;
  const mod = (await import('@/assets/geo/china.json')) as { default?: unknown };
  geoCache = mod.default ?? mod;
  return geoCache;
}

/** 测试用：清空缓存 */
export function clearChinaGeoCache(): void {
  geoCache = null;
}

/** 地图系列数据项 */
export interface MapValueItem {
  /** 省名 */
  name: string;
  /** 数量 */
  value: number;
}

/** 带经纬度的打点项 */
export interface MapPointItem {
  /** 点名称 */
  name: string;
  /** 坐标：`[经度, 纬度]` */
  value: [number, number];
}

/** 图表项（后端 charts 返回的 ECharts option 形状） */
type ChartOption = Record<string, unknown> & { series?: unknown };

/**
 * 图表列表里是否含地图系列。
 *
 * @param charts 图表 option 列表
 * @returns 含 `series.type=map` 时返回 true
 */
export function hasMapChart(charts: ChartOption[]): boolean {
  return charts.some((item) => Array.isArray(item.series) && item.series.some((s) => isMapSeries((s ?? {}) as Record<string, unknown>)));
}
