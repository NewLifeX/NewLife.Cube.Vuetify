/**
 * 关联表远程模糊检索（SPA-20r）。
 *
 * 外键搜索项在没有 `dataSource`（关联表太大，不适合一次性下发全集）时，
 * 按用户输入的关键字远程检索前 20 条候选，只提交关联键：
 * - 用户实体：`/Cube/UserSearch?key=`；
 * - 其它实体：`/api/{entity}?q=`。
 *
 * 这里把"响应归一 + 请求顺序控制 + 已选项回显"集中成纯逻辑，组件只负责渲染，
 * 便于单测覆盖"慢请求不覆盖新查询""失败不伪装成暂无数据"等时序规则。
 */
import { t } from '@/i18n';
import {
  mapKeyOf,
  readMapProvider,
  resolveMapSearchEndpoint,
  type MapProviderMeta,
} from '@/utils/searchControl';
import type { DataField } from '@newlifex/cube';
import { normalizeMapOptions, toMapKey } from '@newlifex/cube';

/** 远程检索选项 */
export interface MapSearchOption {
  value: number | string;
  label: string;
}

/** 远程检索状态（供组件同步到视图） */
export interface MapSearchState {
  options: MapSearchOption[];
  loading: boolean;
  error: string;
}

/** 创建关联检索加载器的依赖 */
export interface MapSearchLoaderOptions {
  /** 关联表信息 */
  provider: MapProviderMeta | null;
  /** 关联键字段名（提交用） */
  keyName: string;
  /** 发请求；由组件注入 API 客户端，便于测试替换 */
  request: (config: { url: string; params: Record<string, unknown> }) => Promise<unknown>;
  /** 当前已选的关联键 */
  selected: () => unknown;
  /** 当前值可用的既有显示名（来自列表行，优先于编号回显） */
  selectedLabel?: () => string | undefined;
  /** 状态回写 */
  update: (state: MapSearchState) => void;
  /** 输入防抖毫秒数，默认 300 */
  delay?: number;
}

/** 关联检索加载器 */
export interface MapSearchLoader {
  /** 立即加载指定关键字 */
  load(keyword: string): Promise<void>;
  /** 输入变化：立即作废旧请求，防抖后加载 */
  search(keyword: string): void;
  /** 重试上一次查询 */
  retry(): void;
  /** 卸载清理 */
  dispose(): void;
  /** 最近一次查询关键字 */
  readonly keyword: string;
}

/**
 * 解包列表响应：兼容 `{ code, data: [...] }` 信封、`{ data: { items } }` 与直接数组。
 *
 * @param body 响应体
 * @returns 行数组；无法识别时返回空数组
 */
export function normalizeMapRows(body: unknown): Array<Record<string, unknown>> {
  const pickList = (value: unknown): Array<Record<string, unknown>> | null => {
    if (Array.isArray(value)) return value as Array<Record<string, unknown>>;
    if (value && typeof value === 'object') {
      const items = (value as { items?: unknown }).items;
      if (Array.isArray(items)) return items as Array<Record<string, unknown>>;
    }
    return null;
  };
  const direct = pickList(body);
  if (direct) return direct;
  const data = (body as { data?: unknown } | null | undefined)?.data;
  return pickList(data) ?? [];
}

/**
 * 关联行 → 选项。
 *
 * 实现已上收到 `@newlifex/cube`（键取 `provider.key`、显示字段逐级退回），此处保留历史签名。
 *
 * @param row 关联表行
 * @param provider 关联表信息
 * @param keyName 关联键字段名
 * @returns 选项；键无效时返回 null
 */
export function toMapOption(
  row: Record<string, unknown>,
  provider: MapProviderMeta | null,
  keyName: string,
): MapSearchOption | null {
  const key = keyName || provider?.key || 'Id';
  // 共享包签名是 (provider, row)，键取 provider.key
  const one = normalizeMapOptions({ key, display: provider?.display }, [row])[0];
  return one ? { value: one.value, label: one.label } : null;
}

/**
 * 当前值归一：空值与非法值视为未选择。
 *
 * 复用共享包的 `toMapKey`，保证各皮肤提交的关联键形态一致。
 *
 * @param value 原始值
 * @returns 数字、字符串或 undefined
 */
export function toMapValue(value: unknown): number | string | undefined {
  return toMapKey(value);
}

/**
 * 创建关联检索加载器。
 *
 * 旧请求作废采用"递增序号"而非取消网络请求：关联表查询很轻，作废响应即可；
 * `search` 先递增序号，保证防抖窗口内返回的旧响应也不会覆盖新输入。
 *
 * @param opts 依赖
 * @returns 加载器
 */
export function createMapSearchLoader(opts: MapSearchLoaderOptions): MapSearchLoader {
  const delay = opts.delay ?? 300;
  const endpoint = resolveMapSearchEndpoint(opts.provider);
  let seq = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let keyword = '';
  let lastList: MapSearchOption[] = [];

  /** 保证已选项即使不在结果中也保留名称或编号占位 */
  function decorate(list: MapSearchOption[]): MapSearchOption[] {
    const selected = toMapValue(opts.selected());
    if (selected === undefined) return list;
    if (list.some((item) => String(item.value) === String(selected))) return list;
    const known = (opts.selectedLabel?.() ?? '').trim();
    return [{ value: selected, label: known || `#${selected}` }, ...list];
  }

  function emit(loading: boolean, error: string, list: MapSearchOption[]): void {
    lastList = list;
    opts.update({ loading, error, options: decorate(list) });
  }

  async function load(text: string): Promise<void> {
    keyword = text;
    if (!endpoint) {
      emit(false, '', []);
      return;
    }
    const current = ++seq;
    emit(true, '', lastList);
    try {
      const body = await opts.request({
        url: endpoint.url,
        params: { [endpoint.keywordParam]: text || undefined, ...endpoint.params },
      });
      if (current !== seq) return;
      const rows = normalizeMapRows(body);
      const list = rows
        .map((row) => toMapOption(row, opts.provider, opts.keyName))
        .filter((item): item is MapSearchOption => item != null);
      emit(false, '', list);
    } catch {
      if (current !== seq) return;
      // 明确失败：保留已选项回显，但不展示上一次查询的结果
      emit(false, t('关联数据搜索失败，请重试'), []);
    }
  }

  function search(text: string): void {
    // 输入即作废在途请求并清空旧建议：旧响应即使在防抖窗口内返回，也不得覆盖新查询
    seq++;
    keyword = (text ?? '').trim();
    if (timer) clearTimeout(timer);
    emit(true, '', []);
    timer = setTimeout(() => {
      timer = null;
      void load(keyword);
    }, delay);
  }

  function retry(): void {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    void load(keyword);
  }

  function dispose(): void {
    seq++;
    if (timer) clearTimeout(timer);
    timer = null;
  }

  return {
    load,
    search,
    retry,
    dispose,
    get keyword() {
      return keyword;
    },
  };
}

/**
 * 字段 → 检索加载器依赖的公共推导：关联信息与提交键一次性算好。
 *
 * @param field 字段元数据
 * @returns 关联表信息与提交的关联键字段名
 */
export function mapSearchContext(field: DataField): { provider: MapProviderMeta | null; keyName: string } {
  const provider = readMapProvider(field);
  return { provider, keyName: mapKeyOf(field, provider) };
}
