import { describe, expect, it } from 'vitest';
import type { DataField } from '@newlifex/cube';
import {
  buildConfigSubmitData,
  buildSubmitData,
  formatFieldErrors,
  isBlank,
  isExplicitUserClear,
  isExplicitUserValueClear,
  isFieldRequired,
  isFieldVisible,
  isUserFieldChanged,
  isUserUnassociatedValue,
  mappedUserClearMessage,
  normalizeFieldValue,
  resolveRestoredUserValue,
  sameUserValue,
  validateFields,
  validateUnsafeConfigUserClears,
} from '@/utils/form';

const field = (patch: Partial<DataField>): DataField => ({ name: 'Value', typeName: 'String', ...patch });

describe('normalizeFieldValue', () => {
  it('数值类型与数值枚举转数字', () => {
    expect(normalizeFieldValue(field({ typeName: 'Int32' }), '42')).toBe(42);
    expect(normalizeFieldValue(field({ name: 'Kind', typeName: '测试枚举', dataSource: { '1': '甲' } }), '1')).toBe(1);
  });

  it('多选数组转逗号串', () => {
    const multi = field({ itemType: 'multipleSelect' });
    expect(normalizeFieldValue(multi, ['1', '2'])).toBe('1,2');
    expect(normalizeFieldValue(multi, '1,2')).toBe('1,2');
  });

  it('布尔开关归一', () => {
    expect(normalizeFieldValue(field({ typeName: 'Boolean' }), true)).toBe(true);
    expect(normalizeFieldValue(field({ typeName: 'Boolean' }), 'true')).toBe(true);
    expect(normalizeFieldValue(field({ typeName: 'Boolean' }), 0)).toBe(false);
  });

  it('非数值字符串保持并去空白', () => {
    expect(normalizeFieldValue(field({}), '  abc ')).toBe('abc');
    expect(normalizeFieldValue(field({}), '')).toBe('');
  });
});

describe('buildSubmitData', () => {
  it('只回传表单字段并补齐主键', () => {
    const fields = [
      field({ name: 'Name' }),
      field({ name: 'Age', typeName: 'Int32' }),
    ];
    const data = buildSubmitData(fields, { id: 7, name: '小明', age: '18', extra: 'x' }, 'Id', true);
    expect(data).toEqual({ Name: '小明', Age: 18, Id: 7 });
  });

  it('映射字段提交关联键', () => {
    const fields = [field({ name: 'RoleName', mapField: 'RoleId', typeName: 'String' })];
    const data = buildSubmitData(fields, { roleName: '管理员', roleId: 2 }, 'Id', false);
    expect(data).toEqual({ RoleId: 2 });
  });

  it('映射用户字段提交关联编号，实际清空时不猜测关联键可空性', () => {
    const virtual = field({ name: 'OwnerName', mapField: 'OwnerId', mapTypeName: 'Int32', typeName: 'String', nullable: true, itemType: 'user' });
    expect(buildSubmitData([virtual], { OwnerId: 7 }, 'Id', false)).toEqual({ OwnerId: 7 });
    expect(normalizeFieldValue(virtual, 7)).toBe(7);
    // 未清空：保留原始值
    expect(normalizeFieldValue(virtual, 0, false)).toBe(0);
    expect(normalizeFieldValue(virtual, null, false)).toBeNull();
    expect(normalizeFieldValue(virtual, '', false)).toBe('');
    // 实际清空：映射关联键可空性未知，返回 undefined 且不提交该键
    expect(normalizeFieldValue(virtual, '', true)).toBeUndefined();
    expect(normalizeFieldValue(virtual, null, true)).toBeUndefined();
    expect(buildSubmitData([virtual], { OwnerId: '' }, 'Id', false)).toEqual({});
    expect(buildSubmitData([virtual], { OwnerId: null }, 'Id', false)).toEqual({});
    // 实体部分 PUT：未改用户关联不写入请求（避免覆盖并发更新）
    expect(buildSubmitData([virtual], { OwnerId: null }, 'Id', false, { OwnerId: null })).toEqual({});
    expect(buildSubmitData([virtual], { OwnerId: 0 }, 'Id', false, { OwnerId: 0 })).toEqual({});
    expect(buildSubmitData([virtual], { OwnerId: 7 }, 'Id', false, { OwnerId: 7 })).toEqual({});
    // 实际修改仍提交新编号
    expect(buildSubmitData([virtual], { OwnerId: 8 }, 'Id', false, { OwnerId: 7 })).toEqual({ OwnerId: 8 });
  });

  it('非映射用户字段只在实际清空时按自身元数据清空', () => {
    const nonNullInt = field({ name: 'UserId', typeName: 'Int32', itemType: 'user' });
    const nullableInt = field({ name: 'UserId', typeName: 'Int32', itemType: 'user', nullable: true });
    const nonNullText = field({ name: 'UserCode', typeName: 'String', itemType: 'user' });
    const nullableText = field({ name: 'UserCode', typeName: 'String', itemType: 'user', nullable: true });

    expect(normalizeFieldValue(nonNullInt, '', true)).toBe(0);
    expect(normalizeFieldValue(nullableInt, '', true)).toBeNull();
    expect(normalizeFieldValue(nonNullText, '', true)).toBe('');
    expect(normalizeFieldValue(nullableText, '', true)).toBeNull();
    expect(buildSubmitData([nonNullInt], { UserId: '' }, 'Id', false, { UserId: 7 })).toEqual({ UserId: 0 });
    expect(buildSubmitData([nullableInt], { UserId: '' }, 'Id', false, { UserId: 7 })).toEqual({ UserId: null });

    // 初值 0/null/有效 ID 未改动：实体部分 PUT 不包含关联键
    expect(normalizeFieldValue(nullableInt, 0, false)).toBe(0);
    expect(buildSubmitData([nullableInt], { UserId: 0 }, 'Id', false, { UserId: 0 })).toEqual({});
    expect(buildSubmitData([nullableInt], { UserId: null }, 'Id', false, { UserId: null })).toEqual({});
    expect(buildSubmitData([nullableInt], { UserId: 7 }, 'Id', false, { UserId: 7 })).toEqual({});
    // 实际修改仍提交
    expect(buildSubmitData([nullableInt], { UserId: 8 }, 'Id', false, { UserId: 7 })).toEqual({ UserId: 8 });
  });

  it('用户值与变化判定：空值互等、数字按数值比较', () => {
    expect(sameUserValue(null, '')).toBe(true);
    expect(sameUserValue(undefined, null)).toBe(true);
    expect(sameUserValue('7', 7)).toBe(true);
    expect(sameUserValue(0, null)).toBe(false);
    const userField = field({ name: 'UserId', itemType: 'user' });
    expect(isExplicitUserValueClear(userField, null, 7)).toBe(true);
    expect(isExplicitUserValueClear(userField, null, null)).toBe(false);
    expect(isExplicitUserValueClear(userField, '', '')).toBe(false);
    // 原始未关联（空串/null/0/缺失）被清空属于恢复原状，不提示“删除关联”
    expect(isExplicitUserValueClear(userField, null, '')).toBe(false);
    expect(isExplicitUserValueClear(userField, '', null)).toBe(false);
    expect(isExplicitUserValueClear(userField, null, 0)).toBe(false);
    expect(isExplicitUserValueClear(userField, undefined, undefined)).toBe(false);
    expect(isUserUnassociatedValue(null)).toBe(true);
    expect(isUserUnassociatedValue('')).toBe(true);
    expect(isUserUnassociatedValue(0)).toBe(true);
    expect(isUserUnassociatedValue('0')).toBe(true);
    expect(isUserUnassociatedValue(7)).toBe(false);
    const user = field({ name: 'UserId', itemType: 'user' });
    expect(isUserFieldChanged(user, { UserId: 7 }, { UserId: 7 })).toBe(false);
    expect(isUserFieldChanged(user, { UserId: 8 }, { UserId: 7 })).toBe(true);
    expect(isUserFieldChanged(user, { UserId: null }, { UserId: 7 })).toBe(true);
    expect(isUserFieldChanged(user, { UserId: null }, {})).toBe(false);
    expect(isUserFieldChanged(user, { UserId: 7 }, {})).toBe(true);
  });
});

describe('校验', () => {
  it('必填与条件必填', () => {
    expect(isFieldRequired(field({ required: true }))).toBe(true);
    const conditional = field({ name: 'Code', requiredWhen: (model) => model.enable === true });
    expect(isFieldRequired(conditional, { enable: true })).toBe(true);
    expect(isFieldRequired(conditional, { enable: false })).toBe(false);
  });

  it('visibleWhen 控制可见性', () => {
    const conditional = field({ visibleWhen: (model) => model.show === true });
    expect(isFieldVisible(conditional, { show: true })).toBe(true);
    expect(isFieldVisible(conditional, { show: false })).toBe(false);
  });

  it('必填为空给出字段错误', () => {
    const errors = validateFields([field({ name: 'ShortText', displayName: '短文本', required: true })], { shortText: '  ' });
    expect(errors).toEqual([{ field: 'ShortText', message: '短文本不能为空' }]);
  });

  it('长度、邮箱、手机、URL 与 JSON 校验', () => {
    const fields = [
      field({ name: 'Name', displayName: '名称', length: 3 }),
      field({ name: 'Mail', displayName: '邮箱', itemType: 'mail' }),
      field({ name: 'Mobile', displayName: '手机', itemType: 'mobile' }),
      field({ name: 'Url', displayName: '网址', itemType: 'url' }),
      field({ name: 'JsonVal', displayName: 'Json', itemType: 'json' }),
    ];
    const errors = validateFields(fields, {
      name: 'abcdef',
      mail: 'bad',
      mobile: '123',
      url: 'not-url',
      jsonVal: '{bad',
    });
    expect(errors.map((item) => item.field)).toEqual(['Name', 'Mail', 'Mobile', 'Url', 'JsonVal']);
  });

  it('映射用户字段仅在实际清空时报错，初始 null 未改动不报错', () => {
    const virtual = field({
      name: 'OwnerName',
      displayName: '负责人',
      mapField: 'OwnerId',
      mapTypeName: 'Int32',
      typeName: 'String',
      nullable: true,
      itemType: 'user',
    });
    const message = '无法确定关联键是否可空，不能清空负责人；请重新选择用户或取消修改';

    expect(isExplicitUserClear(virtual, { OwnerId: null })).toBe(true);
    expect(isExplicitUserClear(virtual, { OwnerId: null }, { OwnerId: null })).toBe(false);
    expect(isExplicitUserClear(virtual, { OwnerId: null }, { OwnerId: '' })).toBe(false);
    expect(isExplicitUserClear(virtual, { OwnerId: '' }, { OwnerId: null })).toBe(false);
    expect(isExplicitUserClear(virtual, { OwnerId: null }, { OwnerId: 0 })).toBe(false);
    expect(isExplicitUserClear(virtual, { OwnerId: null }, { OwnerId: 7 })).toBe(true);
    expect(isExplicitUserClear(virtual, { OwnerId: 0 }, { OwnerId: 0 })).toBe(false);
    expect(resolveRestoredUserValue(virtual, { OwnerId: null }, { OwnerId: '' })).toEqual({ restore: true, value: '' });
    expect(resolveRestoredUserValue(virtual, { OwnerId: null }, { OwnerId: null })).toEqual({ restore: true, value: null });
    expect(resolveRestoredUserValue(virtual, { OwnerId: null }, { OwnerId: 7 })).toEqual({ restore: false });

    expect(validateFields([virtual], {})).toEqual([]);
    expect(validateFields([virtual], { OwnerId: 3 })).toEqual([]);
    expect(validateFields([virtual], { OwnerId: 0 })).toEqual([]);
    expect(validateFields([virtual], { OwnerId: null })).toEqual([{ field: 'OwnerName', message }]);
    expect(validateFields([virtual], { OwnerId: null }, { OwnerId: null })).toEqual([]);
    expect(validateFields([virtual], { OwnerId: null }, { OwnerId: 7 })).toEqual([{ field: 'OwnerName', message }]);
  });

  it('实体编辑 PUT：未改用户关联字段不进入请求体', () => {
    const user = field({ name: 'UserId', typeName: 'Int32', itemType: 'user', nullable: true });
    expect(buildSubmitData([user], { Id: 5, UserId: 7 }, 'Id', true, { Id: 5, UserId: 7 })).toEqual({ Id: 5 });
    expect(buildSubmitData([user], { Id: 5, UserId: 0 }, 'Id', true, { Id: 5, UserId: 0 })).toEqual({ Id: 5 });
    expect(buildSubmitData([user], { Id: 5, UserId: null }, 'Id', true, { Id: 5, UserId: null })).toEqual({ Id: 5 });
    expect(buildSubmitData([user], { Id: 5, UserId: 8 }, 'Id', true, { Id: 5, UserId: 7 })).toEqual({ UserId: 8, Id: 5 });
  });

  it('用户字段必填按关联键校验，0 视为未选择', () => {
    const virtual = field({
      name: 'OwnerName',
      displayName: '负责人',
      mapField: 'OwnerId',
      mapTypeName: 'Int32',
      typeName: 'String',
      itemType: 'user',
      required: true,
    });

    expect(validateFields([virtual], {})).toEqual([{ field: 'OwnerName', message: '负责人不能为空' }]);
    expect(validateFields([virtual], { OwnerId: 0 })).toEqual([{ field: 'OwnerName', message: '负责人不能为空' }]);
    expect(validateFields([virtual], { OwnerId: '0' })).toEqual([{ field: 'OwnerName', message: '负责人不能为空' }]);
    expect(validateFields([virtual], { OwnerId: 3 })).toEqual([]);
    expect(validateFields([virtual], { OwnerId: null })).toEqual([
      { field: 'OwnerName', message: '无法确定关联键是否可空，不能清空负责人；请重新选择用户或取消修改' },
    ]);
    // 初始 null 未改动时按必填处理，不误报“清空”
    expect(validateFields([virtual], { OwnerId: null }, { OwnerId: null })).toEqual([
      { field: 'OwnerName', message: '负责人不能为空' },
    ]);
  });

  it('配置页只阻止用户字段实际清空，其他字段保持原样', () => {
    const mapped = field({
      name: 'OwnerName',
      displayName: '负责人',
      mapField: 'OwnerId',
      mapTypeName: 'Int32',
      typeName: 'String',
      nullable: true,
      itemType: 'user',
    });
    const plain = field({ name: 'UserId', displayName: '用户', typeName: 'Int32', nullable: true, itemType: 'user' });
    const normal = field({ name: 'Name', displayName: '名称', typeName: 'String' });
    const readonlyNormal = field({ name: 'Mode', displayName: '模式', typeName: 'String', readOnly: true });
    const mappedMessage = '无法确定关联键是否可空，不能清空负责人；请重新选择用户或取消修改';
    const plainMessage = '无法确定关联键是否可空，不能清空用户；请重新选择用户或取消修改';

    expect(mappedUserClearMessage(mapped)).toBe(mappedMessage);
    // 初始 null 未改动：不得误报清空，原值可继续保存
    expect(
      validateUnsafeConfigUserClears([mapped, normal, readonlyNormal], { OwnerId: null, Name: '配置值', Mode: '固定' }, { OwnerId: null, Name: '配置值', Mode: '固定' }),
    ).toEqual([]);
    // 用户实际清空：映射与非映射用户字段都阻止（配置 nullable 不可信）
    expect(
      validateUnsafeConfigUserClears([mapped, normal, readonlyNormal], { OwnerId: null, Name: '配置值', Mode: '固定' }, { OwnerId: 8, Name: '配置值', Mode: '固定' }),
    ).toEqual([{ field: 'OwnerName', message: mappedMessage }]);
    expect(validateUnsafeConfigUserClears([plain], { UserId: null }, { UserId: 7 })).toEqual([
      { field: 'UserId', message: plainMessage },
    ]);
    // 未改动的 0/null、普通字段、只读字段不产生错误
    expect(validateUnsafeConfigUserClears([mapped, plain], { OwnerId: 0, UserId: null }, { OwnerId: 0, UserId: null })).toEqual([]);
    expect(validateUnsafeConfigUserClears([normal, readonlyNormal], {}, {})).toEqual([]);
    expect(validateUnsafeConfigUserClears([field({ name: 'Required', required: true })], {}, {})).toEqual([]);
  });

  it('配置整对象保存：原始未关联值精确恢复，原关联清空阻止', () => {
    const mapped = field({
      name: 'OwnerName',
      displayName: '负责人',
      mapField: 'OwnerId',
      mapTypeName: 'Int32',
      typeName: 'String',
      nullable: true,
      itemType: 'user',
    });
    const normal = field({ name: 'Name', displayName: '名称', typeName: 'String' });
    const readonlyNormal = field({ name: 'Mode', displayName: '模式', typeName: 'String', readOnly: true });
    const fields = [mapped, normal, readonlyNormal];
    const message = '无法确定关联键是否可空，不能清空负责人；请重新选择用户或取消修改';

    // 初始空串：选人再清空，精确恢复 ''，其他配置继续保存
    expect(
      buildConfigSubmitData(
        fields,
        { OwnerId: null, Name: '配置值', Mode: '固定' },
        { OwnerId: '', Name: '配置值', Mode: '固定' },
      ),
    ).toEqual({ data: { OwnerId: '', Name: '配置值', Mode: '固定' }, errors: [] });
    // 初始 null：同样精确保留 null
    expect(
      buildConfigSubmitData(
        fields,
        { OwnerId: null, Name: '配置值', Mode: '固定' },
        { OwnerId: null, Name: '配置值', Mode: '固定' },
      ),
    ).toEqual({ data: { OwnerId: null, Name: '配置值', Mode: '固定' }, errors: [] });
    // 原有效关联被清空：阻止，不生成请求体
    expect(
      buildConfigSubmitData(
        fields,
        { OwnerId: null, Name: '配置值', Mode: '固定' },
        { OwnerId: 8, Name: '配置值', Mode: '固定' },
      ),
    ).toEqual({ data: null, errors: [{ field: 'OwnerName', message }] });
    // 初始空串未触碰：原样提交空串
    expect(
      buildConfigSubmitData(
        fields,
        { OwnerId: '', Name: '配置值', Mode: '固定' },
        { OwnerId: '', Name: '配置值', Mode: '固定' },
      ),
    ).toEqual({ data: { OwnerId: '', Name: '配置值', Mode: '固定' }, errors: [] });
  });

  it('隐藏字段不参与校验', () => {
    const hidden = field({ name: 'Code', displayName: '编码', required: true, visibleWhen: () => false });
    expect(validateFields([hidden], {})).toEqual([]);
  });

  it('isBlank 覆盖空数组与空白串', () => {
    expect(isBlank([])).toBe(true);
    expect(isBlank('  ')).toBe(true);
    expect(isBlank(0)).toBe(false);
  });

  it('formatFieldErrors 合并提示', () => {
    expect(formatFieldErrors([{ field: 'A', message: 'A不能为空' }, { field: 'B', message: 'B不能为空' }])).toBe(
      'A不能为空；B不能为空',
    );
  });
});