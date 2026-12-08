import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from '@/i18n';
import {
  CRON_PRESETS,
  cronIncompleteHint,
  cronSegmentCount,
  describeCron,
  describeCronSegment,
  isCompleteCron,
  normalizeCron,
  splitCron,
} from '@/utils/cron';

afterEach(() => setLocale('zh-CN'));

describe('Cron 表达式编辑器（SPA-34r）', () => {
  it('拆分与完整性：不足补 *，段数不足给出提示', () => {
    expect(splitCron('0 0 9 * * *')).toEqual(['0', '0', '9', '*', '*', '*']);
    expect(splitCron('0 30')).toEqual(['0', '30', '*', '*', '*', '*']);
    expect(cronSegmentCount('0 0 9 * * *')).toBe(6);
    expect(isCompleteCron('0 0 9 * *')).toBe(false);
    expect(cronIncompleteHint('0 0 9')).toContain('3');
    expect(cronIncompleteHint('')).not.toBe('');
    expect(cronIncompleteHint('0 0 9 * * *')).toBe('');
  });

  it('星期 / 月份英文缩写提交前归一为数字', () => {
    expect(normalizeCron('0 0 9 ? * MON')).toBe('0 0 9 ? * 1');
    expect(normalizeCron('0 0 9 ? * mon-fri')).toBe('0 0 9 ? * 1-5');
    expect(normalizeCron('0 0 9 ? JAN *')).toBe('0 0 9 ? 1 *');
    // 非缩写段原样保留
    expect(normalizeCron('*/10 * * * * *')).toBe('*/10 * * * * *');
  });

  it('人话预览：描述常见写法，星期用整词', () => {
    expect(describeCronSegment('minute', '*/5')).toBe('每 5 分钟');
    expect(describeCronSegment('week', '*')).toBe('每周任意一天');
    expect(describeCronSegment('week', '1-5')).toBe('从 周一 到 周五');
    expect(describeCronSegment('week', '1')).toBe('周一');
    expect(describeCronSegment('hour', '*')).toBe('每小时');
    expect(describeCronSegment('month', '3')).toBe('3 月');
    expect(describeCronSegment('minute', '1,2')).toBe('01、02');

    const summary = describeCron('0 0 9 ? * MON');
    expect(summary).toContain('09');
    expect(summary).toContain('周一');
    // 不完整表达式不产出预览
    expect(describeCron('0 0 9')).toBe('');
  });

  it('英文词表：预览文案随语言切换', () => {
    setLocale('en-US');
    expect(describeCronSegment('minute', '*/5')).toBe('Every 5 minute');
    expect(CRON_PRESETS.every((preset) => preset.value.split(' ').length === 6)).toBe(true);
  });
});
