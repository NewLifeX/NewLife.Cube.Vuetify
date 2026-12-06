/**
 * 用户远程搜索的响应归一与请求顺序控制。
 *
 * 用户字段（后端 `itemType=user`）通过 `/Cube/UserSearch?key=` 取前 20 条建议，
 * 表单与搜索都提交用户编号。这里集中处理：
 * - 兼容 `{ code, data: [...] }` 信封与直接数组；
 * - 名称优先昵称，附姓名/编码便于区分同名；无名称回退 `#编号`；
 * - 已选用户不在新结果中时保留名称回显，避免退化成编号；
 * - 请求失败明确暴露错误，不把失败伪装成“暂无数据”；
 * - 输入变化立即作废旧请求，慢响应不得覆盖新查询。
 */
import type { DataField } from '@newlifex/cube';
import { t } from '@/i18n';
import { isUserField } from '@/utils/search';

/** 用户搜索建议项 */
export interface UserSearchOption {
  value: number;
  label: string;
}

/** 用户搜索状态（供组件同步到视图） */
export interface UserSearchState {
  options: UserSearchOption[];
  loading: boolean;
  error: string;
}

/** 创建用户搜索加载器的依赖 */
export interface UserSearchLoaderOptions {
  /** 调 `/Cube/UserSearch`，返回响应体 */
  request: (keyword: string) => Promise<unknown>;
  /** 当前选中的用户编号 */
  selected: () => number | undefined;
  /** 当前值可用的既有显示名（优先于编号回显） */
  selectedLabel?: () => string | undefined;
  /** 状态回写 */
  update: (state: UserSearchState) => void;
  /** 输入防抖毫秒数，默认 300 */
  delay?: number;
}

/** 用户搜索加载器 */
export interface UserSearchLoader {
  /** 立即加载指定关键字（首屏、重试与测试直接调用） */
  load(keyword: string): Promise<void>;
  /** 输入变化：立即作废旧请求，防抖后加载 */
  search(keyword: string): void;
  /** 重试上一次查询 */
  retry(): void;
  /** 外部值变化后刷新回显 */
  refresh(): void;
  /** 卸载清理 */
  dispose(): void;
  /** 最近一次查询关键字 */
  readonly keyword: string;
}

function pickString(row: Record<string, unknown>, names: string[]): string {
  for (const name of names) {
    const value = row[name];
    if (value !== undefined && value !== null && String(value).trim() !== '') return String(value).trim();
  }
  return '';
}

/** 用户行 → 选项；名称优先昵称，附姓名与编码便于区分同名 */
export function toUserOption(row: Record<string, unknown>): UserSearchOption | null {
  const id = Number(row.id ?? row.Id ?? 0);
  if (!Number.isFinite(id) || id <= 0) return null;
  const name = pickString(row, ['name', 'Name']);
  const displayName = pickString(row, ['displayName', 'DisplayName']);
  const code = pickString(row, ['code', 'Code']);
  const primary = displayName || name || code || `#${id}`;
  const extras = [...new Set([name, code].filter((item) => item && item !== primary))];
  return { value: id, label: extras.length ? `${primary}（${extras.join(' / ')}）` : primary };
}

/** 解包 `/Cube/UserSearch` 响应：兼容 `{ code, data: [...] }` 信封与直接数组 */
export function normalizeUserSearchRows(body: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(body)) return body as Array<Record<string, unknown>>;
  const data = (body as { data?: unknown } | null | undefined)?.data;
  return Array.isArray(data) ? (data as Array<Record<string, unknown>>) : [];
}

/** 当前值归一为数字编号（0/空/非法值视为未选择） */
export function toUserId(value: unknown): number | undefined {
  const id = Number(value);
  return Number.isFinite(id) && id > 0 ? id : undefined;
}

/**
 * 只读用户字段展示值：既有映射名必须对应当前初始 ID，ID 变化后不能继续显示旧用户名称。
 *
 * @param value 当前编号
 * @param initialValue 初始编号
 * @param initialLabel 初始显示名
 * @returns 名称、编号或 `-`
 */
export function resolveUserDisplay(value: unknown, initialValue: unknown, initialLabel?: string): string {
  const id = toUserId(value);
  if (!id) return '-';
  const label = (initialLabel ?? '').trim();
  if (label && id === toUserId(initialValue)) return label;
  return String(value);
}

/**
 * 用户字段是否只读。
 *
 * 与后端元数据约定一致：映射字段通过关联键提交，显示属性即使标记 readOnly 也仍应可编辑；
 * 只有非映射字段的 readOnly、主键或整个表单只读上下文才阻止编辑。
 *
 * @param field 字段元数据
 * @param disabled 表单是否处于只读上下文
 * @returns 是否只读展示
 */
export function isReadonlyUserField(field: DataField, disabled = false): boolean {
  if (!isUserField(field)) return false;
  if (disabled) return true;
  if (field.primaryKey) return true;
  return !!field.readOnly && !field.mapField;
}

/**
 * 创建用户搜索加载器。
 *
 * 旧请求作废采用“递增序号”而非取消网络请求：用户表查询很轻，作废响应即可；
 * `search` 先递增序号，保证防抖窗口内返回的旧响应也不会覆盖新输入。
 */
export function createUserSearchLoader(opts: UserSearchLoaderOptions): UserSearchLoader {
  const delay = opts.delay ?? 300;
  let seq = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let keyword = '';
  let lastList: UserSearchOption[] = [];
  let lastLoading = false;
  let lastError = '';
  let selectedId: number | undefined;
  let selectedOption: UserSearchOption | null = null;

  /** 保证已选用户即使不在结果中也保留名称或编号占位 */
  function decorate(list: UserSearchOption[]): UserSearchOption[] {
    const id = opts.selected();
    if (!id) {
      selectedId = undefined;
      selectedOption = null;
      return list;
    }
    if (selectedId !== id) {
      selectedId = id;
      selectedOption = null;
    }
    const hit = list.find((item) => item.value === id);
    if (hit) selectedOption = hit;
    else if (!selectedOption) {
      // 优先使用调用方提供的既有映射名；没有名称时用 `#编号` 占位，不伪造名称
      const known = opts.selectedLabel?.()?.trim();
      selectedOption = { value: id, label: known || `#${id}` };
    }
    if (list.some((item) => item.value === id)) return list;
    return [selectedOption, ...list];
  }

  function emit(loading: boolean, error: string, list: UserSearchOption[]): void {
    lastLoading = loading;
    lastError = error;
    lastList = list;
    opts.update({ loading, error, options: decorate(list) });
  }

  async function load(text: string): Promise<void> {
    keyword = text;
    const current = ++seq;
    emit(true, '', lastList);
    try {
      const rows = normalizeUserSearchRows(await opts.request(text));
      if (current !== seq) return;
      const list = rows.map(toUserOption).filter((item): item is UserSearchOption => item != null);
      emit(false, '', list);
    } catch {
      if (current !== seq) return;
      // 明确失败：保留已选用户回显，但不展示上一次查询的结果
      emit(false, t('用户搜索失败，请重试'), []);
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

  function refresh(): void {
    emit(lastLoading, lastError, lastList);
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
    refresh,
    dispose,
    get keyword() {
      return keyword;
    },
  };
}
