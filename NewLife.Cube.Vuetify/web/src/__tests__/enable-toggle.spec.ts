import { describe, expect, it } from 'vitest';
import type { DataField } from '@newlifex/cube';
import { joinKeys, normalizeBool, readKey, resolveEnableField } from '@/utils/enableToggle';

const field = (patch: Partial<DataField>): DataField => ({ name: 'Value', typeName: 'String', ...patch });

describe('resolveEnableField', () => {
  it('识别布尔类型的 Enable 字段', () => {
    expect(resolveEnableField([field({ name: 'Id', typeName: 'Int32' }), field({ name: 'Enable', typeName: 'Boolean' })])?.name).toBe(
      'Enable',
    );
    // 大小写不敏感
    expect(resolveEnableField([field({ name: 'enable', typeName: 'boolean' })])?.name).toBe('enable');
  });

  it('非布尔或非 Enable 字段不作为启停字段', () => {
    expect(resolveEnableField([field({ name: 'Enable', typeName: 'Int32' })])).toBeUndefined();
    expect(resolveEnableField([field({ name: 'IsActive', typeName: 'Boolean' })])).toBeUndefined();
    expect(resolveEnableField([field({ name: 'Enabled', typeName: 'Boolean' })])).toBeUndefined();
    expect(resolveEnableField(undefined)).toBeUndefined();
  });

  it('缺少 typeName 时按开关控件兜底识别', () => {
    expect(resolveEnableField([field({ name: 'Enable', typeName: '', itemType: 'switch' })])?.name).toBe('Enable');
  });
});

describe('normalizeBool', () => {
  it('归一常见后端布尔外形', () => {
    expect(normalizeBool(true)).toBe(true);
    expect(normalizeBool(false)).toBe(false);
    expect(normalizeBool(1)).toBe(true);
    expect(normalizeBool(0)).toBe(false);
    expect(normalizeBool('true')).toBe(true);
    expect(normalizeBool('1')).toBe(true);
    expect(normalizeBool('false')).toBe(false);
    expect(normalizeBool(null)).toBe(false);
    expect(normalizeBool(undefined)).toBe(false);
  });
});

describe('readKey', () => {
  it('按主键名大小写不敏感取值并保留原始类型', () => {
    expect(readKey({ Id: 12 }, 'Id')).toBe(12);
    expect(readKey({ id: 7 }, 'Id')).toBe(7);
    expect(readKey({ ID: 'x' }, 'Id')).toBe('x');
    expect(readKey({ Name: 'a' }, 'Id')).toBeUndefined();
    expect(readKey(null, 'Id')).toBeUndefined();
  });
});

describe('joinKeys', () => {
  it('剔除空值与重复主键并保持顺序', () => {
    expect(joinKeys([3, '1', 3, '', null, undefined, '2'])).toBe('3,1,2');
    expect(joinKeys([])).toBe('');
  });
});
