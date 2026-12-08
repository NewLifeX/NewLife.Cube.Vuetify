import { describe, expect, it } from 'vitest';
import {
  chartApiPrefix,
  chartApiUrl,
  chartsNeedMap,
  hasMapSeries,
  isRenderableChart,
  normalizeChartList,
  prepareChartOption,
  toChartProbeResult,
} from '@/utils/listChart';
import { CHINA_MAP_NAME } from '@/utils/chinaMap';

describe('图表入口按数据出现（SPA-30r）', () => {
  it('接口地址按实体路径推导为 /api/{Area}/{Controller}/charts', () => {
    expect(chartApiPrefix('/Admin/Tenant')).toBe('/api/Admin/Tenant');
    expect(chartApiPrefix('/admin/tenant')).toBe('/api/Admin/Tenant');
    expect(chartApiUrl('/Cube/Area')).toBe('/api/Cube/Area/charts');
  });

  it('探测结果：空数据 / 解析失败不显示按钮，非空保留选项', () => {
    expect(toChartProbeResult({ code: 0, data: [] })).toEqual({ available: false, charts: [] });
    expect(toChartProbeResult(null)).toEqual({ available: false, charts: [] });
    expect(toChartProbeResult({ data: { charts: [] } }).available).toBe(false);

    const charts = [{ series: [{ type: 'bar' }] }];
    expect(toChartProbeResult({ data: charts })).toEqual({ available: true, charts });
    expect(normalizeChartList(charts)).toEqual(charts);
    expect(normalizeChartList({ data: { charts } })).toEqual(charts);
  });

  it('图表可渲染性：必须有 series 数组；地图系列单独识别', () => {
    expect(isRenderableChart({ series: [] })).toBe(true);
    expect(isRenderableChart({ title: '空' })).toBe(false);
    expect(isRenderableChart(null)).toBe(false);
    expect(hasMapSeries({ series: [{ type: 'map' }] })).toBe(true);
    expect(chartsNeedMap([{ series: [{ type: 'bar' }] }, { series: [{ type: 'map' }] }])).toBe(true);
    expect(chartsNeedMap([{ series: [{ type: 'bar' }] }])).toBe(false);
  });

  it('地图 option 渲染前归一：省份简称对齐 GeoJSON，补 geo 坐标系', () => {
    const prepared = prepareChartOption({
      series: [
        { type: 'map', map: 'china', data: [{ name: '四川省', value: 2 }] },
        { type: 'scatter', coordinateSystem: 'geo', data: [{ name: '成都', value: [104.06, 30.67] }] },
      ],
    }) as { geo?: { map?: string }; series: Array<Record<string, unknown>> };
    expect(prepared.geo?.map).toBe(CHINA_MAP_NAME);
    expect((prepared.series[0].data as Array<{ name: string }>)[0].name).toBe('四川');
  });
});
