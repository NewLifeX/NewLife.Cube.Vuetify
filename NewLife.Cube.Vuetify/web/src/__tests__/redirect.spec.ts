import { describe, expect, it } from 'vitest';
import { buildLoginLocation, isAuthPath, resolveLoginRedirect } from '@/utils/redirect';

describe('登录回跳', () => {
  it('认证相关路径识别', () => {
    expect(isAuthPath('/login')).toBe(true);
    expect(isAuthPath('/register?x=1')).toBe(true);
    expect(isAuthPath('/forgot-password')).toBe(true);
    expect(isAuthPath('/School/Student')).toBe(false);
  });

  it('只接受安全的站内回跳地址', () => {
    expect(resolveLoginRedirect('/School/Student')).toBe('/School/Student');
    expect(resolveLoginRedirect('https://evil.example')).toBe('/home');
    expect(resolveLoginRedirect('//evil.example')).toBe('/home');
    expect(resolveLoginRedirect('/login')).toBe('/home');
    expect(resolveLoginRedirect(undefined)).toBe('/home');
  });

  it('构造登录页地址并保留回跳', () => {
    expect(buildLoginLocation('/School/Student?x=1')).toEqual({ path: '/login', query: { redirect: '/School/Student?x=1' } });
    expect(buildLoginLocation('/login')).toEqual({ path: '/login' });
  });
});
