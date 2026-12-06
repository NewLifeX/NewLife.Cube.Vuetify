import { describe, expect, it } from 'vitest';
import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import type { DataField } from '@newlifex/cube';
import FieldInput from '@/components/FieldInput.vue';

const ownerField: DataField = {
  name: 'OwnerName',
  displayName: '负责人',
  typeName: 'String',
  itemType: 'user',
  mapField: 'OwnerId',
  mapTypeName: 'Int32',
};

type FieldInputProps = InstanceType<typeof FieldInput>['$props'];

async function render(props: FieldInputProps) {
  const app = createSSRApp({ render: () => h(FieldInput, props) });
  return renderToString(app);
}

describe('FieldInput 只读用户字段', () => {
  it('ID 与初始值一致时显示既有映射名', async () => {
    const html = await render({ field: ownerField, value: 8, initialValue: 8, initialLabel: '李四', disabled: true });
    expect(html).toContain('>李四</span>');
    expect(html).not.toContain('>8</span>');
  });

  it('ID 变化后不显示旧名称，显示当前编号', async () => {
    const html = await render({ field: ownerField, value: 9, initialValue: 8, initialLabel: '李四', disabled: true });
    expect(html).not.toContain('李四');
    expect(html).toContain('>9</span>');
  });
});