import { describe, expect, it } from 'vitest';
import type { DataField } from '@newlifex/cube';
import {
  hasSearchDataSource,
  isAutoAttachedFilterField,
  mapKeyOf,
  readMapProvider,
  resolveAreaEntity,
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
    // 有 mapField 但没有 mapProvider：无法确定关联表，仍是外键，绝不走 range
    expect(resolveSearchControl(field({ name: 'OwnerId', typeName: 'Int32', mapField: 'OwnerId' }))).not.toBe('range');
  });

  it('用户自己配置的裸数值过滤保留（Role.TenantId / Department.ParentId），只有自动附加裸列隐藏', () => {
    // 实测：Role.TenantId 是裸 Int32（无 mapProvider），是用户可配置的过滤条件 → 必须保留
    expect(resolveSearchControl(field({ name: 'TenantId', displayName: '租户', typeName: 'Int32', description: '角色所属组合，0表示全局角色' }))).toBe('text');
    // 实测：Department.ParentId 有 dataSource → 下拉
    expect(resolveSearchControl(field({ name: 'ParentId', displayName: '父级', typeName: 'Int32', dataSource: { '1': '总公司' } }))).toBe('select');
    // 无显示名的裸数值也不隐藏（保守：多一个数字框胜过多丢一个条件）
    expect(resolveSearchControl(field({ name: 'Count', typeName: 'Int32' }))).toBe('text');

    // 实测：UserOnline.SessionId/AppId 是自动附加的裸文本列（无描述、无映射）→ 隐藏
    expect(resolveSearchControl(field({ name: 'SessionId', displayName: '会话', typeName: 'String', length: 50 }))).toBe('hidden');
    expect(resolveSearchControl(field({ name: 'AppId', displayName: '客户端应用', typeName: 'String', length: 50 }))).toBe('hidden');

    const fields = [
      field({ name: 'q', kind: 'keyword' }),
      field({ name: 'SessionId', displayName: '会话', typeName: 'String' }),
      field({ name: 'TenantId', displayName: '租户', typeName: 'Int32', description: '角色所属组合' }),
      field({ name: 'Name', displayName: '名称', typeName: 'String', description: '名称' }),
    ];
    expect(visibleSearchFields(fields).map((item) => item.name)).toEqual(['TenantId', 'Name']);
  });

  it('自动附加裸列判据：主键 / 外键 / 字典 / 有描述 / 数值 一律不隐藏', () => {
    expect(isAutoAttachedFilterField(field({ name: 'SessionId', typeName: 'String' }))).toBe(true);
    expect(isAutoAttachedFilterField(field({ name: 'Id', typeName: 'String', primaryKey: true }))).toBe(false);
    expect(isAutoAttachedFilterField(field({ name: 'X', typeName: 'String', mapField: 'X' }))).toBe(false);
    expect(isAutoAttachedFilterField(field({ name: 'X', typeName: 'String', mapProvider: { entity: 'Tenant' } }))).toBe(false);
    expect(isAutoAttachedFilterField(field({ name: 'X', typeName: 'String', itemType: 'user' }))).toBe(false);
    expect(isAutoAttachedFilterField(field({ name: 'X', typeName: 'String', lovCode: 'RoleTypes' }))).toBe(false);
    expect(isAutoAttachedFilterField(field({ name: 'X', typeName: 'String', description: '说明' }))).toBe(false);
    expect(isAutoAttachedFilterField(field({ name: 'X', typeName: 'Int32' }))).toBe(false);
  });

  it('mapProvider 兼容 camelCase、PascalCase 与 JSON 字符串，缺实体时不误判', () => {
    expect(readMapProvider(field({ name: 'A', mapProvider: { Entity: 'Tenant', Key: 'Id', Display: 'Name', Table: 'Tenant' } as never }))).toEqual({
      entity: 'Tenant',
      key: 'Id',
      display: 'Name',
      table: 'Tenant',
    });
    expect(readMapProvider(field({ name: 'B', mapProvider: '{"entity":"Tenant","display":"Name"}' as never }))).toEqual({
      entity: 'Tenant',
      key: undefined,
      display: 'Name',
      table: undefined,
    });
    expect(readMapProvider(field({ name: 'C', mapProvider: { foo: 1 } as never }))).toBeNull();
    expect(readMapProvider(field({ name: 'D', mapProvider: 'not-json' as never }))).toBeNull();
    expect(readMapProvider(field({ name: 'E' }))).toBeNull();
  });

  it('远程检索接口：统一 key 参数，用户走 /Cube/UserSearch（无 /api），其它按区域与实体拼 /api/{area}/{entity}', () => {
    // 实测：/api/Cube/UserSearch 是 404，用户搜索必须在 /Cube/UserSearch
    const user = readMapProvider(field({ name: 'UserId', mapProvider: { entity: 'User', display: 'Name' } }));
    expect(resolveMapSearchEndpoint(user)).toEqual({ url: '/Cube/UserSearch', keywordParam: 'key' });

    // 实测：/api/Admin/Department?q=admin 返回 0 条，key=admin 返回 8 条；关键字统一用 key
    const dept = readMapProvider(field({ name: 'DeptId', mapProvider: { entity: 'Department', display: 'Name' } }));
    expect(resolveMapSearchEndpoint(dept)).toEqual({
      url: '/api/Admin/Department',
      keywordParam: 'key',
      params: { pageSize: 20 },
    });

    // Cube 区实体（Area）不能拼成 /api/Admin/Area
    const area = readMapProvider(field({ name: 'AreaId', mapProvider: { entity: 'Area', key: 'Id', display: 'Name' } }));
    expect(resolveMapSearchEndpoint(area)).toEqual({ url: '/api/Cube/Area', keywordParam: 'key', params: { pageSize: 20 } });

    // table 自带区域前缀时按前缀走
    const prefixed = readMapProvider(field({ name: 'A', mapProvider: { table: 'Cube/CronJob' } }));
    expect(resolveMapSearchEndpoint(prefixed)?.url).toBe('/api/Cube/CronJob');

    expect(resolveMapSearchEndpoint(null)).toBeNull();
  });

  it('区域/实体推导与表名：PascalCase 拼接，未知实体归 Admin', () => {
    expect(resolveAreaEntity({ entity: 'Tenant' })).toEqual({ area: 'Admin', entity: 'Tenant' });
    expect(resolveAreaEntity({ entity: 'cronjob' })).toEqual({ area: 'Cube', entity: 'Cronjob' });
    expect(resolveAreaEntity({ table: 'admin/department' })).toEqual({ area: 'Admin', entity: 'Department' });
    expect(resolveAreaEntity({ entity: '' })).toBeNull();

    const provider = readMapProvider(field({ name: 'TenantName', mapField: 'TenantId', mapProvider: { table: 'admin/tenant' } }));
    expect(mapKeyOf(field({ name: 'TenantName', mapField: 'TenantId' }), provider)).toBe('TenantId');
    expect(mapKeyOf(field({ name: 'Owner' }), provider)).toBe('Owner');
    expect(toPascalCase('/admin/tenant')).toBe('Admin/Tenant');
    expect(hasSearchDataSource(field({ name: 'A', dataSource: {} }))).toBe(false);
  });
});
