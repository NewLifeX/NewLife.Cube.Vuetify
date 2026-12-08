import { describe, expect, it } from 'vitest';
import type { DataField } from '@newlifex/cube';
import {
  hasSearchDataSource,
  mapKeyOf,
  readMapProvider,
  resolveMapSearchEndpoint,
  resolveSearchControl,
  toPascalCase,
  visibleSearchFields,
} from '@/utils/searchControl';

const field = (patch: Partial<DataField> & Record<string, unknown>): DataField => patch as DataField;

describe('关联字段搜索控件（SPA-20r）', () => {
  it('外键字段不再退化成数值区间：有 mapProvider 走远程关联，有 dataSource 走下拉', () => {
    const remote = field({ name: 'TenantId', typeName: 'Int32', mapField: 'TenantId', mapProvider: { entity: 'Tenant', key: 'Id', display: 'Name' } });
    expect(resolveSearchControl(remote)).toBe('map');

    const small = field({ name: 'TenantId', typeName: 'Int32', mapField: 'TenantId', mapProvider: { entity: 'Tenant' }, dataSource: { '1': '租户一' } });
    expect(resolveSearchControl(small)).toBe('select');

    // 用户实体仍走专用用户检索
    expect(resolveSearchControl(field({ name: 'UserId', typeName: 'Int32', itemType: 'user' }))).toBe('user');
  });

  it('无数据源、无映射的纯数值列不渲染搜索项；有映射的数值列保留', () => {
    expect(resolveSearchControl(field({ name: 'Count', typeName: 'Int32' }))).toBe('hidden');
    expect(resolveSearchControl(field({ name: 'OrderId', typeName: 'Int64', mapField: 'OrderId' }))).toBe('hidden');
    // 关联键 + mapProvider 是外键，不是纯数值
    expect(resolveSearchControl(field({ name: 'DeptId', typeName: 'Int32', mapField: 'DeptId', mapProvider: { entity: 'Department' } }))).toBe('map');

    const fields = [
      field({ name: 'q', kind: 'keyword' }),
      field({ name: 'Count', typeName: 'Int32' }),
      field({ name: 'Name', typeName: 'String' }),
    ];
    expect(visibleSearchFields(fields).map((item) => item.name)).toEqual(['Name']);
  });

  it('mapProvider 兼容 camelCase、PascalCase 与 JSON 字符串，缺实体时不误判', () => {
    expect(readMapProvider(field({ name: 'A', mapProvider: { Entity: 'Tenant', Key: 'Id', Display: 'Name', Table: 'Tenant' } }))).toEqual({
      entity: 'Tenant',
      key: 'Id',
      display: 'Name',
      table: 'Tenant',
    });
    expect(readMapProvider(field({ name: 'B', mapProvider: '{"entity":"Tenant","display":"Name"}' }))).toEqual({
      entity: 'Tenant',
      key: undefined,
      display: 'Name',
      table: undefined,
    });
    expect(readMapProvider(field({ name: 'C', mapProvider: { foo: 1 } }))).toBeNull();
    expect(readMapProvider(field({ name: 'D', mapProvider: 'not-json' }))).toBeNull();
    expect(readMapProvider(field({ name: 'E' }))).toBeNull();
  });

  it('远程检索接口：用户走 UserSearch，其它实体走列表接口并取前 20 条', () => {
    const user = readMapProvider(field({ name: 'UserId', mapProvider: { entity: 'User', display: 'Name' } }));
    expect(resolveMapSearchEndpoint(user)).toEqual({ url: '/Cube/UserSearch', keywordParam: 'key' });

    const tenant = readMapProvider(field({ name: 'TenantId', mapProvider: { entity: 'tenants', display: 'Name' } }));
    expect(resolveMapSearchEndpoint(tenant)).toEqual({
      url: '/api/Tenants',
      keywordParam: 'q',
      params: { pageSize: 20 },
    });
    expect(resolveMapSearchEndpoint(null)).toBeNull();
  });

  it('关联键与表名：优先 mapField / table，路径段按 PascalCase 拼接', () => {
    const provider = readMapProvider(field({ name: 'TenantName', mapField: 'TenantId', mapProvider: { table: 'admin/tenant' } }));
    expect(mapKeyOf(field({ name: 'TenantName', mapField: 'TenantId' }), provider)).toBe('TenantId');
    expect(mapKeyOf(field({ name: 'Owner' }), provider)).toBe('Owner');
    expect(toPascalCase('/admin/tenant')).toBe('Admin/Tenant');
    expect(hasSearchDataSource(field({ name: 'A', dataSource: {} }))).toBe(false);
  });
});
