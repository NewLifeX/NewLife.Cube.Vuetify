import { describe, expect, it } from 'vitest';
import type { TabItem } from '@newlifex/cube';
import { getTabMenuState } from '@/utils/tabMenu';

const tab = (path: string, closable = true): TabItem => ({
  id: path,
  path,
  fullPath: path,
  title: path,
  closable,
});

describe('getTabMenuState', () => {
  it('固定标签可刷新、关闭其他和关闭全部，但不可关闭当前', () => {
    const tabs = [tab('/home', false), tab('/Admin/User'), tab('/Admin/Department')];

    expect(getTabMenuState(tabs, '/home')).toEqual({
      refresh: true,
      close: false,
      closeOthers: true,
      closeAll: true,
    });
  });

  it('仅剩固定标签时关闭类菜单全部禁用', () => {
    expect(getTabMenuState([tab('/home', false)], '/home')).toEqual({
      refresh: true,
      close: false,
      closeOthers: false,
      closeAll: false,
    });
  });

  it('只有一个可关闭标签时禁用关闭其他', () => {
    const state = getTabMenuState([tab('/home', false), tab('/Admin/User')], '/Admin/User');

    expect(state.close).toBe(true);
    expect(state.closeOthers).toBe(false);
    expect(state.closeAll).toBe(true);
  });

  it('可关闭标签作为目标时仍可关闭其他和全部', () => {
    const state = getTabMenuState([tab('/home', false), tab('/A'), tab('/B')], '/A');

    expect(state).toEqual({ refresh: true, close: true, closeOthers: true, closeAll: true });
  });

  it('目标标签不存在或列表为空时全部禁用', () => {
    const tabs = [tab('/home', false), tab('/A')];
    const disabled = { refresh: false, close: false, closeOthers: false, closeAll: false };

    expect(getTabMenuState(tabs, '/missing')).toEqual(disabled);
    expect(getTabMenuState(null, '/home')).toEqual(disabled);
  });
});
