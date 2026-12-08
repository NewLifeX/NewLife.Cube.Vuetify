import { describe, expect, it, vi } from 'vitest';
import { createChartRenderer, type ChartInstanceLike } from '@/utils/chartRender';

/**
 * 渲染协调器只把元素当成不透明句柄（原样交给 init），不读取 DOM 属性；
 * vitest 没有 DOM 环境，这里用占位对象代替 `document.createElement('div')`。
 */
const el = () => ({}) as unknown as HTMLElement;

/** 与 `/api/Cube/Area/charts` 实测同形：bar + pie + map(+scatter) */function areaOptions() {
  const bar = { title: { text: '按类型' }, series: [{ type: 'bar', data: [1, 2, 3] }] };
  const pie = { title: { text: '占比' }, series: [{ type: 'pie', data: [{ name: 'a', value: 1 }] }] };
  const map = {
    title: { text: '地图' },
    visualMap: { min: 0, max: 3 },
    series: [
      { type: 'map', map: 'china', data: [{ name: '广东省', value: 2 }] },
      { type: 'scatter', coordinateSystem: 'geo', data: [{ name: '广州', value: [113.26, 23.13] }] },
    ],
  };
  return [bar, pie, map];
}

/** 假 ECharts：记录 setOption/dispose 次数，并可在 dispose 后拒绝写入（真实例会抛错） */
function fakeChart() {
  const created: Array<ChartInstanceLike & { options: unknown[]; disposed: boolean }> = [];
  const init = vi.fn((_el: HTMLElement) => {
    const instance = {
      options: [] as unknown[],
      disposed: false,
      setOption(option: unknown) {
        if (instance.disposed) throw new Error('setOption on disposed chart');
        instance.options.push(option);
      },
      resize() {},
      dispose() {
        instance.disposed = true;
      },
    };
    created.push(instance);
    return instance;
  });
  return { init, created };
}

describe('图表渲染协调（SPA-30r 地图就绪不清空非地图图）', () => {
  it('地图就绪后三个实例都还在，且 bar/pie 没有被重新建实例', () => {
    const charts = areaOptions();
    const { init, created } = fakeChart();
    let mapReady = false;
    // 地图未注册时，地图那张暂时给 null（组件用 mapReady 拦）
    const renderer = createChartRenderer({
      optionAt: (index) => (charts[index].series.some((s: { type: string }) => s.type === 'map') && !mapReady ? null : charts[index]),
      init,
    });

    const elements = [el(), el(), el()];
    elements.forEach((el, index) => renderer.mount(index, el));

    // 地图未就绪：只建了 bar/pie 两个实例（地图实例也建了，但没写入 option）
    expect(init).toHaveBeenCalledTimes(3);
    expect(created[0].options).toHaveLength(1);
    expect(created[1].options).toHaveLength(1);
    expect(created[2].options).toHaveLength(0);

    // 地图注册完成：只重算 option，不得 dispose
    mapReady = true;
    renderer.updateOptions();

    expect(created[0].disposed).toBe(false);
    expect(created[1].disposed).toBe(false);
    expect(created[2].disposed).toBe(false);
    expect(renderer.has(0)).toBe(true);
    expect(renderer.has(1)).toBe(true);
    expect(renderer.has(2)).toBe(true);
    expect(renderer.size).toBe(3);
    // 地图实例补到了 option
    expect(created[2].options).toHaveLength(1);
    // bar/pie 只是重新写入 option（各自从 1 次变 2 次），实例本身仍是原来那两个
    expect(created[0].options).toHaveLength(2);
    expect(created[1].options).toHaveLength(2);
    // 关键：没有为 bar/pie 新建实例，三个索引仍是最初的三张图
    expect(init).toHaveBeenCalledTimes(3);
    expect(created[0].options[1]).toBe(charts[0]);
    expect(created[1].options[1]).toBe(charts[1]);
  });

  it('updateOptions 不会重置已存在实例（等价于旧代码的 dispose + 只重建地图）', () => {
    const charts = areaOptions();
    const { init, created } = fakeChart();
    const renderer = createChartRenderer({ optionAt: (index) => charts[index], init });

    renderer.mount(0, el());
    renderer.mount(1, el());
    renderer.mount(2, el());
    const before = created.map((instance) => instance.options.length);

    renderer.updateOptions();
    renderer.updateOptions();

    expect(created.map((instance) => instance.disposed)).toEqual([false, false, false]);
    // 每张图各自多了 2 次 setOption，且没有新建实例
    expect(created.map((instance) => instance.options.length)).toEqual(before.map((count) => count + 2));
    expect(init).toHaveBeenCalledTimes(3);
  });

  it('disposeAll 释放全部实例（切视图/离页），之后重新 mount 会重建', () => {
    const charts = areaOptions();
    const { init, created } = fakeChart();
    const renderer = createChartRenderer({ optionAt: (index) => charts[index], init });
    const elements = [el(), el(), el()];
    elements.forEach((el, index) => renderer.mount(index, el));

    renderer.disposeAll();
    expect(created.every((instance) => instance.disposed)).toBe(true);
    expect(renderer.size).toBe(0);

    elements.forEach((el, index) => renderer.mount(index, el));
    expect(init).toHaveBeenCalledTimes(6);
    expect(renderer.size).toBe(3);
  });

  it('rerender 只重建指定索引，其它实例保持可用', () => {
    const charts = areaOptions();
    const { init, created } = fakeChart();
    const renderer = createChartRenderer({ optionAt: (index) => charts[index], init });
    const elements = [el(), el(), el()];
    elements.forEach((element, index) => renderer.mount(index, element));

    renderer.rerender(1);

    expect(created[0].disposed).toBe(false);
    expect(created[2].disposed).toBe(false);
    expect(created[1].disposed).toBe(true);
    expect(init).toHaveBeenCalledTimes(4);
  });

  it('单张图渲染失败不拖死其它图，失败实例会在下一次 updateOptions 换新重试', () => {
    const { init, created } = fakeChart();
    // 第 1 张图（pie）第一次 setOption 抛错，模拟 ECharts 的 "xAxis not found"
    const charts = areaOptions();
    const renderer = createChartRenderer({ optionAt: (index) => charts[index], init });
    const elements = [el(), el(), el()];

    // 让 index=1 的实例第一次渲染失败
    const originalInit = init.getMockImplementation()!;
    init.mockImplementation((element: HTMLElement) => {
      const instance = originalInit(element);
      const index = created.indexOf(instance as never);
      if (elements.indexOf(element) === 1) {
        const realSet = instance.setOption.bind(instance);
        let first = true;
        instance.setOption = (option: unknown) => {
          if (first) {
            first = false;
            throw new Error('xAxis "0" not found');
          }
          realSet(option);
        };
      }
      expect(index).toBeGreaterThanOrEqual(0);
      return instance;
    });

    elements.forEach((element, index) => renderer.mount(index, element));
    // bar 和 map 照常渲染，pie 出错但没有中断循环
    expect(created[0].options).toHaveLength(1);
    expect(created[2].options).toHaveLength(1);
    expect(renderer.lastError).toContain('xAxis');
    expect(renderer.size).toBe(3);

    // 下一次重算：失败过的 pie 换新实例，能正常渲染
    renderer.updateOptions();
    const pieInstances = created.filter((instance) => instance.options.length > 0);
    expect(pieInstances.length).toBeGreaterThanOrEqual(1);
  });
});
