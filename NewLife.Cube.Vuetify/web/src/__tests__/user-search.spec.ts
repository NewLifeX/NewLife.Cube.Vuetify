import { describe, expect, it, vi } from 'vitest';
import type { DataField } from '@newlifex/cube';
import {
  createUserSearchLoader,
  isReadonlyUserField,
  normalizeUserSearchRows,
  resolveUserDisplay,
  toUserOption,
  toUserId,
  type UserSearchState,
} from '@/utils/userSearch';

/** 可手动控制完成时机的 Promise */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const tick = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms));

function collect() {
  const states: UserSearchState[] = [];
  return {
    states,
    update(state: UserSearchState) {
      states.push(state);
    },
    last(): UserSearchState {
      return states[states.length - 1];
    },
    labels(): string[] {
      return states[states.length - 1].options.map((item) => item.label);
    },
  };
}

describe('用户搜索响应归一', () => {
  it('兼容信封与直接数组，非法行被过滤', () => {
    expect(normalizeUserSearchRows({ code: 0, data: [{ Id: 1 }] })).toEqual([{ Id: 1 }]);
    expect(normalizeUserSearchRows([{ id: 2 }])).toEqual([{ id: 2 }]);
    expect(normalizeUserSearchRows(null)).toEqual([]);
    expect(normalizeUserSearchRows({ data: 'bad' })).toEqual([]);

    expect(toUserOption({ Id: 7, Name: 'alice', DisplayName: '爱丽丝', Code: 'alice' })).toEqual({
      value: 7,
      label: '爱丽丝（alice）',
    });
    expect(toUserOption({ id: 8, Name: '张三' })).toEqual({ value: 8, label: '张三' });
    expect(toUserOption({ id: 9 })).toEqual({ value: 9, label: '#9' });
    expect(toUserOption({ id: 0, Name: '无效' })).toBeNull();
  });

  it('编号归一：0、空与非法值视为未选择', () => {
    expect(toUserId('12')).toBe(12);
    expect(toUserId(12)).toBe(12);
    expect(toUserId(0)).toBeUndefined();
    expect(toUserId('')).toBeUndefined();
    expect(toUserId(null)).toBeUndefined();
    expect(toUserId('x')).toBeUndefined();
  });

  it('只读展示名称仅在当前 ID 与初始 ID 一致时使用', () => {
    expect(resolveUserDisplay(8, 8, '李四')).toBe('李四');
    expect(resolveUserDisplay('8', 8, '李四')).toBe('李四');
    expect(resolveUserDisplay(9, 8, '李四')).toBe('9');
    expect(resolveUserDisplay(8, null, '李四')).toBe('8');
    expect(resolveUserDisplay(null, 8, '李四')).toBe('-');
    expect(resolveUserDisplay(8, 8, '')).toBe('8');
  });

  it('只读判定遵循元数据约定：Map 映射字段仍可按关联键编辑', () => {
    expect(isReadonlyUserField({ name: 'UserId', itemType: 'user', readOnly: true } as DataField)).toBe(true);
    expect(
      isReadonlyUserField({ name: 'OwnerName', mapField: 'OwnerId', itemType: 'user', readOnly: true } as DataField),
    ).toBe(false);
    expect(isReadonlyUserField({ name: 'OwnerName', mapField: 'OwnerId', itemType: 'user' } as DataField, true)).toBe(true);
    expect(isReadonlyUserField({ name: 'UserId', itemType: 'user', primaryKey: true } as DataField)).toBe(true);
    expect(isReadonlyUserField({ name: 'UserId' } as DataField)).toBe(false);
  });
});

describe('用户搜索加载器', () => {
  it('请求失败明确提示并保留已选用户，不伪装成空结果', async () => {
    const request = vi.fn();
    const state = collect();
    const loader = createUserSearchLoader({
      request,
      selected: () => 7,
      update: state.update,
      delay: 0,
    });

    request.mockRejectedValueOnce(new Error('network down'));
    await loader.load('');

    expect(state.last().error).toBe('用户搜索失败，请重试');
    expect(state.last().loading).toBe(false);
    expect(state.last().options).toEqual([{ value: 7, label: '#7' }]);
  });

  it('重试成功后清除错误并展示新结果', async () => {
    const request = vi.fn();
    const state = collect();
    const loader = createUserSearchLoader({
      request,
      selected: () => 7,
      update: state.update,
      delay: 0,
    });

    request.mockRejectedValueOnce(new Error('network down'));
    await loader.load('');
    expect(state.last().error).toBe('用户搜索失败，请重试');

    request.mockResolvedValueOnce({ code: 0, data: [{ Id: 7, Name: '张三' }, { Id: 8, Name: '李四' }] });
    loader.retry();
    await tick();

    expect(state.last().error).toBe('');
    expect(state.labels()).toEqual(['张三', '李四']);
  });

  it('成功但无匹配时不报错，已选用户仍显示编号', async () => {
    const request = vi.fn().mockResolvedValueOnce({ code: 0, data: [] });
    const state = collect();
    const loader = createUserSearchLoader({
      request,
      selected: () => 7,
      update: state.update,
      delay: 0,
    });

    await loader.load('none');

    expect(state.last().error).toBe('');
    expect(state.last().options).toEqual([{ value: 7, label: '#7' }]);
  });

  it('优先使用既有映射名回显，缺少名称时才用编号占位', async () => {
    const request = vi.fn().mockResolvedValueOnce({ data: [{ Id: 8, Name: '李四' }] });
    const state = collect();
    const loader = createUserSearchLoader({
      request,
      selected: () => 7,
      selectedLabel: () => '既有负责人',
      update: state.update,
      delay: 0,
    });
    await loader.load('');
    expect(state.last().options).toEqual([
      { value: 7, label: '既有负责人' },
      { value: 8, label: '李四' },
    ]);

    const noLabelState = collect();
    const noLabelLoader = createUserSearchLoader({
      request: vi.fn().mockResolvedValueOnce({ data: [{ Id: 8, Name: '李四' }] }),
      selected: () => 7,
      selectedLabel: () => undefined,
      update: noLabelState.update,
      delay: 0,
    });
    await noLabelLoader.load('');
    expect(noLabelState.last().options[0]).toEqual({ value: 7, label: '#7' });
  });

  it('搜索事件先清建议时仍保留刚选名称', async () => {
    const request = vi.fn().mockResolvedValueOnce({ data: [] });
    const state = collect();
    let picked = '张三';
    let selected = 7;
    const loader = createUserSearchLoader({
      request,
      selected: () => selected,
      selectedLabel: () => picked,
      update: state.update,
      delay: 0,
    });

    // 模拟点击建议后 search 事件先到：建议清空，但刚选中的名称仍要保留
    loader.search('张三');
    expect(state.labels()).toEqual(['张三']);
    await tick();
    expect(state.labels()).toEqual(['张三']);

    // ID 变化后旧名称不再用于新 ID 的回显
    picked = '';
    selected = 9;
    loader.refresh();
    expect(state.labels()).toEqual(['#9']);
  });

  it('输入变化后立即清空旧建议，不等新请求完成', async () => {
    const request = vi.fn().mockResolvedValueOnce({ data: [{ Id: 1, Name: '旧建议' }] });
    const state = collect();
    const loader = createUserSearchLoader({
      request,
      selected: () => undefined,
      update: state.update,
      delay: 0,
    });
    await loader.load('');
    expect(state.labels()).toEqual(['旧建议']);

    const pending = deferred<unknown>();
    request.mockImplementationOnce(() => pending.promise);
    loader.search('new');

    // search 同步清空旧建议并进入加载态，避免旧结果在新请求返回前仍可选择
    expect(state.labels()).toEqual([]);
    expect(state.last().loading).toBe(true);

    await tick();
    expect(request).toHaveBeenLastCalledWith('new');
    pending.resolve({ data: [{ Id: 2, Name: '新建议' }] });
    await tick();
    expect(state.labels()).toEqual(['新建议']);
  });

  it('结果不含已选用户时保留名称回显，失败时也不退化为空列表', async () => {
    const request = vi.fn();
    const state = collect();
    const loader = createUserSearchLoader({
      request,
      selected: () => 7,
      update: state.update,
      delay: 0,
    });

    request.mockResolvedValueOnce({ data: [{ Id: 7, Name: '张三' }] });
    await loader.load('');
    expect(state.labels()).toEqual(['张三']);

    request.mockResolvedValueOnce({ data: [{ Id: 8, Name: '李四' }] });
    await loader.load('li');
    expect(state.labels()).toEqual(['张三', '李四']);

    request.mockRejectedValueOnce(new Error('network down'));
    await loader.load('bad');
    expect(state.last().error).toBe('用户搜索失败，请重试');
    // 失败时只保留已选用户，不展示上一次查询的残留结果
    expect(state.labels()).toEqual(['张三']);
  });

  it('新输入立即作废旧请求，慢响应不覆盖新查询', async () => {
    const request = vi.fn();
    const state = collect();
    const loader = createUserSearchLoader({
      request,
      selected: () => undefined,
      update: state.update,
      delay: 0,
    });

    const stale = deferred<unknown>();
    const latest = deferred<unknown>();
    request.mockImplementationOnce(() => stale.promise).mockImplementationOnce(() => latest.promise);

    loader.search('old');
    await tick();
    expect(request).toHaveBeenLastCalledWith('old');

    // 旧请求在途时输入新关键字，序号立即递增
    loader.search('new');
    stale.resolve({ data: [{ Id: 1, Name: '旧结果' }] });
    await tick();
    expect(state.labels()).not.toContain('旧结果');

    expect(request).toHaveBeenLastCalledWith('new');
    latest.resolve({ data: [{ Id: 2, Name: '新结果' }] });
    await tick();
    expect(state.labels()).toContain('新结果');
    expect(state.labels()).not.toContain('旧结果');
  });

  it('连续输入只发起最后一次查询', async () => {
    const request = vi.fn().mockResolvedValue({ data: [] });
    const state = collect();
    const loader = createUserSearchLoader({
      request,
      selected: () => undefined,
      update: state.update,
      delay: 0,
    });

    loader.search('a');
    loader.search('ab');
    await tick();

    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith('ab');
  });
});
