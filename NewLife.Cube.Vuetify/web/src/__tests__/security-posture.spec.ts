import { describe, expect, it } from 'vitest';
import { PASSWORD_STRENGTH_MAX, computeSecurityScore, scorePasswordStrength } from '@/utils/securityPosture';

describe('安全评分（真实状态派生）', () => {
  it('启用 + 邮箱 + 手机 + MFA（可用且已开启）→ 100', () => {
    expect(
      computeSecurityScore({
        enable: true,
        mailVerified: true,
        mobileVerified: true,
        mfaEnabled: true,
        mfaAvailable: true,
      }),
    ).toBe(100);
  });

  it('未开启 MFA 能力时不计入分母', () => {
    expect(computeSecurityScore({ enable: true, mailVerified: false, mobileVerified: false, mfaAvailable: false })).toBe(33);
    expect(computeSecurityScore({ enable: true, mailVerified: true, mobileVerified: true, mfaAvailable: false })).toBe(100);
    // 能力可用但未开启：100 分中扣 40
    expect(
      computeSecurityScore({ enable: true, mailVerified: true, mobileVerified: true, mfaEnabled: false, mfaAvailable: true }),
    ).toBe(60);
  });

  it('未启用账号或全部未验证时为 0/低分，缺失字段按未满足处理', () => {
    expect(computeSecurityScore({})).toBe(0);
    expect(computeSecurityScore({ enable: true })).toBe(33);
    expect(computeSecurityScore({ enable: true, mailVerified: true })).toBe(67);
    expect(computeSecurityScore({ enable: true, mailVerified: 'true' as unknown as boolean })).toBe(33);
  });
});

describe('密码强度条打分', () => {
  it('空串 0 分，非空至少 1 分，不超过上限', () => {
    expect(scorePasswordStrength('')).toBe(0);
    expect(scorePasswordStrength('abc')).toBe(1);
    expect(scorePasswordStrength('abcdefgh')).toBe(1);
    expect(scorePasswordStrength('abcd1234')).toBe(2);
    expect(scorePasswordStrength('Abcd1234!')).toBe(PASSWORD_STRENGTH_MAX);
    expect(scorePasswordStrength('Abcdefgh1234!XYZ')).toBe(PASSWORD_STRENGTH_MAX);
  });
});
