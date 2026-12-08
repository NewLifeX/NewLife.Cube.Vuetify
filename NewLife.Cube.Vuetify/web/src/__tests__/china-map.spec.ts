import { describe, expect, it } from 'vitest';
import {
  CHINA_MAP_NAME,
  clearChinaGeoCache,
  hasMapChart,
  isMapChartEmpty,
  loadChinaGeoJson,
  normalizeMapOption,
  normalizeProvinceName,
  toProvinceShortName,
} from '@/utils/chinaMap';

/** 与后端 AreaController.OnGetCharts 的地图 option 同形 */
const mapOption = {
  title: { text: '地图分布' },
  visualMap: { min: 0, max: 3, inRange: { color: ['#e0f3f8', '#08519c'] } },
  series: [
    {
      name: '省份',
      type: 'map',
      map: 'china',
      data: [
        { name: '广东省', value: 2 },
        { name: '内蒙古自治区', value: 1 },
      ],
    },
    {
      name: '城市',
      type: 'scatter',
      coordinateSystem: 'geo',
      data: [{ name: '广州', value: [113.26, 23.13] }],
    },
  ],
};

describe('离线中国地图（SPA-30r）', () => {
  it('省份名称归一：全称 ↔ 简称，未知名称不抛错', () => {
    expect(toProvinceShortName('广东省')).toBe('广东');
    expect(toProvinceShortName('内蒙古自治区')).toBe('内蒙古');
    expect(toProvinceShortName('广西壮族自治区')).toBe('广西');
    expect(toProvinceShortName('香港特别行政区')).toBe('香港');
    expect(toProvinceShortName('北京')).toBe('北京');
    expect(toProvinceShortName('')).toBe('');
    expect(normalizeProvinceName('广东')).toBe('广东省');
    expect(normalizeProvinceName('内蒙古')).toBe('内蒙古自治区');
    expect(normalizeProvinceName('不存在的地方')).toBe('不存在的地方');
  });

  it('地图 option 归一：省名转简称、补 geo 让散点有坐标、非地图 option 原样返回', () => {
    const normalized = normalizeMapOption(mapOption) as typeof mapOption & { geo?: Record<string, unknown> };
    const [province, city] = normalized.series as Array<Record<string, unknown>>;
    expect((province.data as Array<{ name: string }>).map((item) => item.name)).toEqual(['广东', '内蒙古']);
    expect(province.map).toBe(CHINA_MAP_NAME);
    expect(province.geoIndex).toBe(0);
    expect(normalized.geo).toMatchObject({ map: CHINA_MAP_NAME, roam: true });
    // 散点保持经纬度，不被改名
    expect((city.data as Array<{ value: number[] }>)[0].value).toEqual([113.26, 23.13]);

    const bar = { series: [{ type: 'bar', data: [1, 2] }] };
    expect(normalizeMapOption(bar)).toBe(bar);
  });

  it('地图识别与空数据判定', () => {
    expect(hasMapChart([mapOption])).toBe(true);
    expect(hasMapChart([{ series: [{ type: 'bar' }] }])).toBe(false);
    expect(hasMapChart([])).toBe(false);
    expect(isMapChartEmpty({ series: [{ type: 'map', data: [{ name: '北京', value: 0 }] }] })).toBe(true);
    expect(isMapChartEmpty(mapOption)).toBe(false);
  });

  it('GeoJSON 随包发布：包含 34 个省级行政区，无在线地图依赖', async () => {
    clearChinaGeoCache();
    const geo = (await loadChinaGeoJson()) as { type: string; features: Array<{ properties: { name: string } }> };
    expect(geo.type).toBe('FeatureCollection');
    const names = geo.features.map((feature) => feature.properties.name);
    expect(names).toContain('广东');
    expect(names).toContain('内蒙古');
    expect(names.length).toBeGreaterThanOrEqual(34);
  });
});
