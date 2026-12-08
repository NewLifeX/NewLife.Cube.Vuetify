/**
 * 离线中国地图（SPA-30r）。
 *
 * 列表页图表入口在 `series.type=map` 时渲染地图，数据全部随前端包发布：
 * GeoJSON 从 `src/assets/geo/china.json` 按需动态导入，**不引用任何在线地图服务**。
 *
 * 省份名称存在两种写法——地区库是「广东省」「内蒙古自治区」全称，GeoJSON 用「广东」「内蒙古」简称，
 * 不改名的话地图上不会有任何区域被着色，因此数据侧与地图侧都过一遍归一。
 */

/** 地图注册名。与 ECharts map 类型、散点 coordinateSystem 共用 */
export const CHINA_MAP_NAME = 'china';

/** 简称 → 全称（用于把简称还原成带后缀的行政区名） */
const PROVINCE_FULL_NAME: Record<string, string> = {
  北京: '北京市',
  天津: '天津市',
  上海: '上海市',
  重庆: '重庆市',
  河北: '河北省',
  山西: '山西省',
  辽宁: '辽宁省',
  吉林: '吉林省',
  黑龙江: '黑龙江省',
  江苏: '江苏省',
  浙江: '浙江省',
  安徽: '安徽省',
  福建: '福建省',
  江西: '江西省',
  山东: '山东省',
  河南: '河南省',
  湖北: '湖北省',
  湖南: '湖南省',
  广东: '广东省',
  海南: '海南省',
  四川: '四川省',
  贵州: '贵州省',
  云南: '云南省',
  陕西: '陕西省',
  甘肃: '甘肃省',
  青海: '青海省',
  台湾: '台湾省',
  内蒙古: '内蒙古自治区',
  广西: '广西壮族自治区',
  西藏: '西藏自治区',
  宁夏: '宁夏回族自治区',
  新疆: '新疆维吾尔自治区',
  香港: '香港特别行政区',
  澳门: '澳门特别行政区',
};

/** 行政区划后缀（长的在前，避免「自治区」先被吃掉） */
const REGION_SUFFIX = /(特别行政区|维吾尔自治区|壮族自治区|回族自治区|自治区|省|市)$/u;

/**
 * 把地区名称统一成简称，供地图数据与 GeoJSON 对照。
 *
 * @param name 地区名（全称、简称均可）
 * @returns 简称；无法识别时返回去掉后缀後的原始文本
 * @example toProvinceShortName('内蒙古自治区') // '内蒙古'
 */
export function toProvinceShortName(name: string): string {
  const text = (name ?? '').trim();
  if (!text) return text;
  const short = text.replace(REGION_SUFFIX, '');
  if (PROVINCE_FULL_NAME[short]) return short;
  // 简称本身就在表里（如「香港」）时直接返回，避免被后缀规则误删
  if (PROVINCE_FULL_NAME[text]) return text;
  return short || text;
}

/**
 * 把地区名称归一成带行政区后缀的全称。
 *
 * @param name 地区名（可为简称）
 * @returns 全称；无法识别时原样返回
 * @example normalizeProvinceName('广东') // '广东省'
 */
export function normalizeProvinceName(name: string): string {
  const text = (name ?? '').trim();
  if (!text) return text;
  if (Object.values(PROVINCE_FULL_NAME).includes(text)) return text;
  return PROVINCE_FULL_NAME[toProvinceShortName(text)] ?? text;
}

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

/** 系列是否为地图 */
function isMapSeries(series: Record<string, unknown>): boolean {
  return series.type === 'map';
}

/**
 * 图表列表里是否含地图系列。
 *
 * @param charts 图表 option 列表
 * @returns 含 `series.type=map` 时返回 true
 */
export function hasMapChart(charts: ChartOption[]): boolean {
  return charts.some((item) => Array.isArray(item.series) && item.series.some((s) => isMapSeries((s ?? {}) as Record<string, unknown>)));
}

/**
 * 地图 option 归一：数据名称转简称、补齐 `geo` 让按经纬度的散点有坐标系可落点、补齐 visualMap。
 *
 * 后端的 map 系列只给 `map: 'china'` 与数据，散点用 `coordinateSystem: 'geo'`；
 * 只有注册地图但不补 `geo` 组件时散点无处落脚。这里把地图系列自身的图形参数复制一份到 `geo`，
 * 两处保持一致（同一份 GeoJSON、同一份视觉参数）。
 *
 * @param item 原始 option
 * @returns 归一后的 option；非地图 option 原样返回（引用不变）
 */
export function normalizeMapOption(item: ChartOption): ChartOption {
  const series = item.series;
  if (!Array.isArray(series)) return item;

  const mapSeries = series.find((s) => isMapSeries((s ?? {}) as Record<string, unknown>)) as Record<string, unknown> | undefined;
  if (!mapSeries) return item;

  const nextSeries = series.map((one) => {
    const s = (one ?? {}) as Record<string, unknown>;
    if (isMapSeries(s) && Array.isArray(s.data)) {
      return {
        ...s,
        map: CHINA_MAP_NAME,
        data: (s.data as Array<Record<string, unknown>>).map((d) => ({
          ...d,
          name: toProvinceShortName(String(d.name ?? '')),
        })),
      };
    }
    return s;
  });

  const geo = {
    map: CHINA_MAP_NAME,
    roam: true,
    zoom: Number(mapSeries.zoom ?? 1.2),
    label: mapSeries.label,
    itemStyle: mapSeries.itemStyle,
    emphasis: mapSeries.emphasis,
  };
  // 散点用 `coordinateSystem: 'geo'` 落到上面这一份 geo 上；地图系列改为按 geoIndex 复用，
  // 避免同一份数据被画两遍（第二遍没有 visualMap 着色，会盖掉省份颜色）
  const withGeo = nextSeries.map((s) => (isMapSeries(s) ? { ...s, geoIndex: 0 } : s));

  return { ...item, geo, series: withGeo };
}

/**
 * 地图数据是否为空（只有零值时 visualMap 着色没有意义，可给出空状态）。
 *
 * @param item option
 * @returns 地图系列所有数据值都为 0 或没有数据时返回 true
 */
export function isMapChartEmpty(item: ChartOption): boolean {
  const series = item.series;
  if (!Array.isArray(series)) return true;
  const mapSeries = series.find((s) => isMapSeries((s ?? {}) as Record<string, unknown>)) as
    | { data?: Array<{ value?: unknown }> }
    | undefined;
  const data = mapSeries?.data;
  if (!Array.isArray(data) || data.length === 0) return true;
  return data.every((d) => !Number(d?.value));
}
