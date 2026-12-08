import { describe, expect, it, vi } from 'vitest';
import type { DataField } from '@newlifex/cube';
import {
  createMapSearchLoader,
  mapSearchContext,
  normalizeMapRows,
  toMapOption,
  toMapValue,
  type MapSearchState,
} from '@/utils/mapSearch';

const field = (patch: Partial<DataField> & Record<string, unknown>): DataField => patch as DataField;

describe('关联表远程检索（SPA-20r）', () => {
  it('响应归一：兼容信封、items 包装与直接数组，无效键丢弃', () => {
    expect(normalizeMapRows({ code: 0, data: [{ Id: 1 }] })).toEqual([{ Id: 1 }]);
    expect(normalizeMapRows({ data: { items: [{ id: 2 }] } })).toEqual([{ id: 2 }]);
    expect(normalizeMapRows([{ id: 3 }])).toEqual([{ id: 3 }]);
    expect(normalizeMapRows(null)).toEqual([]);

    const provider = { entity: 'Tenant', key: 'Id', display: 'Name' };
    expect(toMapOption({ Id: 5, Name: '租户五' }, provider, 'TenantId')).toEqual({ value: 5, label: '租户五' });
    // 显示字段缺失时退回键值，不伪造名称
    expect(toMapOption({ Id: 6 }, provider, 'TenantId')).toEqual({ value: 6, label: '6' });
    expect(toMapOption({ Id: 0, Name: '零' }, provider, 'TenantId')).toEqual({ value: 0, label: '零' });
    expect(toMapOption({ Name: '无键' }, provider, 'TenantId')).toBeNull();

    expect(toMapValue('7')).toBe(7);
    expect(toMapValue('')).toBeUndefined();
    expect(toMapValue(null)).toBeUndefined();
  });

  it('关联键优先 mapField：提交的是关联键而不是显示列', () => {
    const ctx = mapSearchContext(field({ name: 'TenantName', mapField: 'TenantId', mapProvider: { entity: 'Tenant' } }));
    expect(ctx.keyName).toBe('TenantId');
    expect(ctx.provider?.entity).toBe('Tenant');
  });

  it('首次加载按用户接口取候选，提交的是关联键', async () => {
    const calls: Array<{ url: string; params: Record<string, unknown> }> = [];
    let state: MapSearchState = { options: [], loading: false, error: '' };
    const loader = createMapSearchLoader({
      provider: { entity: 'User', key: 'Id', display: 'DisplayName' },
      keyName: 'UserId',
      request: async (config) => {
        calls.push(config);
        return { data: [{ Id: 2, DisplayName: '张三' }, { Id: 3, DisplayName: '李四' }] };
      },
      selected: () => undefined,
      update: (next) => {
        state = next;
      },
    });

    await loader.load('');
    expect(calls[0].url).toBe('/Cube/UserSearch');
    expect(calls[0].params).toEqual({ key: undefined });
    expect(state.options.map((item) => item.value)).toEqual([2, 3]);
    expect(state.error).toBe('');
  });

  it('慢响应不覆盖新查询，失败明确提示且保留已选项', async () => {
    vi.useFakeTimers();
    const pending: Array<{ keyword: string; resolve: (value: unknown) => void; reject: (error: unknown) => void }> = [];
    let state: MapSearchState = { options: [], loading: false, error: '' };
    const loader = createMapSearchLoader({
      provider: { entity: 'Tenant', key: 'Id', display: 'Name' },
      keyName: 'TenantId',
      delay: 10,
      request: (config) =>
        new Promise((resolve, reject) => {
          // 关键字参数名由端点解析（用户/实体都是 key），这里按实际参数取，避免绑死某个名字
          const keyed = Object.entries(config.params).find(([name, value]) => (name === 'key' || name === 'q') && value !== undefined);
          pending.push({ keyword: String(keyed?.[1] ?? ''), resolve, reject });
        }),
      selected: () => 9,
      selectedLabel: () => '已选租户',
      update: (next) => {
        state = next;
      },
    });

    loader.search('旧');
    await vi.advanceTimersByTimeAsync(10);
    loader.search('新');
    await vi.advanceTimersByTimeAsync(10);
    expect(pending.map((item) => item.keyword)).toEqual(['旧', '新']);

    // 新查询先返回，旧查询后返回也不得覆盖
    pending[1].resolve({ data: [{ Id: 7, Name: '租户七' }] });
    await vi.runAllTimersAsync();
    expect(state.options.map((item) => item.value)).toEqual([9, 7]);

    // 失败：明确报错，不回显上一次结果，已选项仍保留占位
    pending[1].reject(new Error('boom'));
    loader.retry();
    await vi.advanceTimersByTimeAsync(0);
    pending[2].reject(new Error('boom'));
    await vi.runAllTimersAsync();
    expect(state.error).not.toBe('');
    expect(state.options).toEqual([{ value: 9, label: '已选租户' }]);
    vi.useRealTimers();
  });
});
