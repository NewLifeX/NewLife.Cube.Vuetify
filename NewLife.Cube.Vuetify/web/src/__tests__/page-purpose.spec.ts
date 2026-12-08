import { describe, expect, it } from 'vitest';
import type { DataField } from '@newlifex/cube';
import {
  AUDIT_DETAIL_MAX_WIDTH,
  AUDIT_DETAIL_MIN_WIDTH,
  auditColumnWidth,
  auditFieldOrder,
  isAuditDetailField,
  isAuditList,
  isAuditResultField,
} from '@/utils/pagePurpose';
import { hasServerMaintenanceAction, hasStandaloneDiagnosis } from '@/utils/systemInfo';

/** 测试运行在 Node 环境（vitest），这里只声明用到的最小 fs 形状，避免为一个断言引入 @types/node */
interface HarnessFileSystem {
  readFileSync(path: URL, encoding: 'utf8'): string;
}

/** 项目没有 @types/node：以动态导入读取页面源码，类型由本地接口收窄 */
async function readSource(relative: string): Promise<string> {
  // 测试目录是 src/__tests__，页面源码在 src/ 下
  const fsModule = (await import(/* @vite-ignore */ 'node:' + 'fs')) as unknown as HarnessFileSystem;
  return fsModule.readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
}

const field = (patch: Record<string, unknown>): DataField =>
  ({ name: String(patch.name ?? 'F'), ...patch }) as unknown as DataField;

/** 与 `GET /api/Admin/Log/meta` 实测一致：Success 显示名被改成 Result；Remark 是详细信息列 */
const logFields: DataField[] = [
  field({ name: 'Category', typeName: 'String', displayName: '类别' }),
  field({ name: 'Action', typeName: 'String', displayName: '操作', minWidth: 120, columnMaxWidth: 220 }),
  field({ name: 'Remark', typeName: 'String', displayName: '详细信息', minWidth: 320, columnMaxWidth: 640 }),
  field({ name: 'LinkId', typeName: 'Int64', displayName: '链接' }),
  field({ name: 'Success', typeName: 'Boolean', displayName: 'Result' }),
  field({ name: 'UserName', typeName: 'String', displayName: '用户名' }),
  field({ name: 'TraceId', typeName: 'String', displayName: '追踪', minWidth: 80, columnMaxWidth: 160 }),
  field({ name: 'CreateTime', typeName: 'DateTime', displayName: '时间', minWidth: 90, columnMaxWidth: 160 }),
];

describe('按用途设计页面：日志审计排版（SPA-66r）', () => {
  it('识别结论列与详细信息列', () => {
    // 结论列按字段名 Success 命中（显示名是 Result，不是判据）
    expect(isAuditResultField(field({ name: 'Success', typeName: 'Boolean', displayName: 'Result' }))).toBe(true);
    // 真实日志表里只有 Success 是结论列，数值/文本列即使名字沾边也不算
    expect(logFields.filter(isAuditResultField).map((item) => item.name)).toEqual(['Success']);
    expect(isAuditResultField(field({ name: 'ResultCount', typeName: 'Int32' }))).toBe(false);
    // 时间列的 status 不算结论列
    expect(isAuditResultField(field({ name: 'StatusTime', typeName: 'DateTime' }))).toBe(false);
    // 名为 Result 的非布尔列不能被误判（显示名不是判据）
    expect(isAuditResultField(field({ name: 'Result', typeName: 'String' }))).toBe(false);

    expect(isAuditDetailField(field({ name: 'Remark', displayName: '详细信息' }))).toBe(true);
    expect(isAuditDetailField(field({ name: '传递参数' }))).toBe(false);
    expect(isAuditDetailField(field({ name: 'Message', displayName: '消息' }))).toBe(true);
  });

  it('结论列前移，其余列相对顺序不变；非审计页原样返回', () => {
    expect(isAuditList(logFields)).toBe(true);
    const ordered = auditFieldOrder(logFields).map((item) => item.name);
    expect(ordered[0]).toBe('Success');
    expect(ordered.slice(1)).toEqual(['Category', 'Action', 'Remark', 'LinkId', 'UserName', 'TraceId', 'CreateTime']);

    const crud = [field({ name: 'Name' }), field({ name: 'Enable', typeName: 'Boolean' })];
    expect(isAuditList(crud)).toBe(false);
    expect(auditFieldOrder(crud)).toBe(crud);
  });

  it('详细信息列给足宽度；已声明区间的列尊重后端声明', () => {
    expect(auditColumnWidth(field({ name: 'Detail' }), true)).toEqual({ min: AUDIT_DETAIL_MIN_WIDTH, max: AUDIT_DETAIL_MAX_WIDTH });
    expect(auditColumnWidth(field({ name: 'Action' }), true)).toBeUndefined();
    // 非审计页不额外加宽
    expect(auditColumnWidth(field({ name: 'Detail' }), false)).toBeUndefined();
    // 后端已声明 minWidth 时不再覆盖
    expect(auditColumnWidth(field({ name: 'Detail', minWidth: 200 }), true)).toBeUndefined();
  });
});

describe('系统信息 / 服务器信息约定（SPA-55n）', () => {
  it('识别器：能辨别独立诊断入口与服务器维护操作', () => {
    expect(hasStandaloneDiagnosis('🩺 系统诊断')).toBe(true);
    expect(hasStandaloneDiagnosis('AI 系统诊断')).toBe(true);
    expect(hasStandaloneDiagnosis('刷新')).toBe(false);
    expect(hasServerMaintenanceAction('内存回收')).toBe(true);
    expect(hasServerMaintenanceAction('重启系统')).toBe(true);
    expect(hasServerMaintenanceAction('重启')).toBe(false);
  });

  it('工作台把诊断放在 AI 助手里，不是独立按钮；服务器信息页不提供内存回收/重启', async () => {
    const home = await readSource('views/home/index.vue');
    // 注释里可以解释"不再提供独立诊断"，但界面文案（模板与脚本里的可见字符串）不得出现「系统诊断」按钮
    const markup = home.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\/[^\n]*/g, '');
    expect(hasStandaloneDiagnosis(markup)).toBe(false);
    // 诊断由 AI 助手承担
    expect(home).toContain('AiDiagnose');
    expect(hasServerMaintenanceAction(home)).toBe(false);

    // 设置中心是服务器信息的承载页：不得出现独立诊断按钮与内存回收/重启
    for (const page of ['views/admin/settings.vue', 'views/admin/special.vue']) {
      const source = await readSource(page);
      expect(hasStandaloneDiagnosis(source)).toBe(false);
      expect(hasServerMaintenanceAction(source)).toBe(false);
    }
  });
});
