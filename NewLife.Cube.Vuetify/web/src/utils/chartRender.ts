/**
 * 列表页图表渲染协调（SPA-30r）。
 *
 * 图表渲染有三个会互相打断的过程：
 * 1. 数据到位后，模板逐个给出容器元素（{@link ChartRenderer.mount}）；
 * 2. 数据里含地图时，异步加载离线 GeoJSON，就绪后要重画地图（{@link ChartRenderer.updateOptions}）；
 * 3. 切换表格/图表视图时释放实例（{@link ChartRenderer.disposeAll}）。
 *
 * 曾经的缺陷：地图就绪时先 `dispose()` 全部实例、再只重建地图系列，同页的柱状/饼图被清空后
 * 不再重建（`/api/Cube/Area/charts` 返回 bar + pie + map 三张图，必然命中）。
 *
 * 这里改成"按索引替换 option"：地图就绪只更新**地图系列所在的那一张**实例，其它图保持原样；
 * 只有整页重建（数据/元数据/视图切换）才整体释放。所有跨异步调用的判断都收在这里，便于单测。
 */

/** 图表项：后端返回的 ECharts option（可再包一层 `{ option }`） */
export type ChartOption = Record<string, unknown>;

/** 每个索引对应的实例（与模板里的 `chartList` 一一对应） */
export interface ChartInstanceLike {
  setOption(option: unknown, opts?: unknown): void;
  resize?(): void;
  dispose?(): void;
}

/** 创建实例的注入（组件里是 `echarts.init`，单测里可换成假实例） */
export type ChartInit = (el: HTMLElement) => ChartInstanceLike;

/** 渲染协调器的依赖 */
export interface ChartRendererOptions {
  /** 取当前索引的 option；返回 null 表示这张图暂时无法渲染（例如地图尚未注册） */
  optionAt: (index: number) => ChartOption | null;
  /** `echarts.init` */
  init: ChartInit;
}

/** 图表渲染协调器 */
export interface ChartRenderer {
  /** 容器元素出现：按索引建实例并渲染当前 option */
  mount(index: number, el: HTMLElement | null): void;
  /** 立即执行挂起的渲染（组件在同一个 tick 内多次触发时由外部调度） */
  flush(): void;
  /**
   * 重算全部实例的 option：只更新已经建好的实例，缺的补建。
   *
   * 用于地图注册完成等"数据本身没变、但渲染能力变了"的场景——**不释放任何实例**，
   * 因此同页的柱状/饼图不会被清空。
   */
  updateOptions(): void;
  /** 释放并重建指定索引（例如该张图的新数据需要重新计算容器尺寸） */
  rerender(index: number): void;
  /** 释放全部实例（切换视图、离页、换页面时调用） */
  disposeAll(): void;
  /** 让已创建的实例按容器尺寸重排（窗口 resize） */
  resizeAll(): void;
  /** 当前实例是否已创建（测试/诊断用） */
  has(index: number): boolean;
  /** 已创建的实例数量 */
  readonly size: number;
  /** 最近一次渲染失败的原因（空串表示没有失败），便于页面提示而不是静默空白 */
  readonly lastError: string;
}

/**
 * 创建渲染协调器。
 *
 * 单张图出错（option 非法、容器尺寸为 0）不能拖死同页其它图：每张图各自 try/catch，
 * 失败只记录原因并跳过。ECharts 在某次 `setOption` 抛错后会把实例标成"渲染中"而不再接受
 * 新的 `setOption`（页面表现为永久空白），因此失败后必须**换一个全新实例**重试。
 *
 * @param opts 依赖
 * @returns 协调器
 */
export function createChartRenderer(opts: ChartRendererOptions): ChartRenderer {
  const instances: Array<ChartInstanceLike | null> = [];
  const elements: Array<HTMLElement | null> = [];
  /** 渲染失败的实例：下次 updateOptions 时先丢弃再重建 */
  const broken = new Set<number>();
  let lastError = '';

  function render(index: number): boolean {
    const option = opts.optionAt(index);
    // 暂时没有 option（例如地图还没注册）不算失败，等 updateOptions 补画
    if (!option) return false;
    const instance = instances[index];
    if (!instance) return false;
    try {
      instance.setOption(option, { notMerge: true });
      return true;
    } catch (ex) {
      // 只影响这一张图，其它图继续渲染
      broken.add(index);
      lastError = ex instanceof Error ? ex.message : String(ex);
      return false;
    }
  }

  function create(index: number, el: HTMLElement): ChartInstanceLike | null {
    try {
      const instance = opts.init(el);
      instances[index] = instance;
      broken.delete(index);
      return instance;
    } catch (ex) {
      instances[index] = null;
      broken.add(index);
      lastError = ex instanceof Error ? ex.message : String(ex);
      return null;
    }
  }

  function ensure(index: number, el: HTMLElement | null): void {
    if (!el) return;
    elements[index] = el;
    // 失败过的实例先丢掉：ECharts 抛错后会锁死自身，复用只会继续空白
    if (broken.has(index) || !instances[index]) {
      instances[index] = create(index, el);
    }
    render(index);
  }

  return {
    mount(index, el) {
      if (!el) {
        // 容器卸载（例如视图切走）：只丢引用，释放交给 disposeAll，避免误杀复用的容器
        elements[index] = null;
        return;
      }
      ensure(index, el);
    },
    flush() {
      for (let index = 0; index < elements.length; index += 1) {
        const el = elements[index];
        if (el) ensure(index, el);
      }
    },
    updateOptions() {
      // 关键：只更新/补建，不 dispose。地图就绪后同页其它图保持已渲染状态
      for (let index = 0; index < elements.length; index += 1) {
        const el = elements[index];
        if (!el) continue;
        ensure(index, el);
      }
    },
    rerender(index) {
      const el = elements[index];
      if (!el) return;
      instances[index]?.dispose?.();
      instances[index] = create(index, el);
      render(index);
    },
    disposeAll() {
      for (const instance of instances) instance?.dispose?.();
      instances.length = 0;
      elements.length = 0;
      broken.clear();
      lastError = '';
    },
    resizeAll() {
      for (const instance of instances) instance?.resize?.();
    },
    has(index) {
      return !!instances[index];
    },
    get size() {
      return instances.filter(Boolean).length;
    },
    get lastError() {
      return lastError;
    },
  };
}
