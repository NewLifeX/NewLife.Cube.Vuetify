import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearRefreshSession,
  getRefreshGeneration,
  getRefreshToken,
  getRememberLogin,
  isRefreshSessionEligible,
  rememberLoginSession,
} from '@/utils/tokenRefreshState';
import { createTokenRefreshPolicy, parseAuthHash } from '@/utils/tokenRefresh';

function installStorage() {
  const store = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
    clear: () => store.clear(),
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  };
  vi.stubGlobal('window', { localStorage });
  return localStorage;
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

beforeEach(() => {
  installStorage();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('刷新会话状态', () => {
  it('记住我成功登录后授予资格，清除时保留勾选偏好但递增会话代数', () => {
    rememberLoginSession(true, 'admin', 'refresh-1');
    expect(isRefreshSessionEligible()).toBe(true);
    expect(getRememberLogin()).toBe(true);
    expect(getRefreshToken()).toBe('refresh-1');

    const generation = getRefreshGeneration();
    clearRefreshSession();

    expect(getRefreshGeneration()).toBe(generation + 1);
    expect(isRefreshSessionEligible()).toBe(false);
    expect(getRefreshToken()).toBeNull();
    expect(getRememberLogin()).toBe(true);
  });

  it('未勾选记住我或缺少刷新令牌时不会授予刷新资格', () => {
    rememberLoginSession(false, 'admin', 'refresh-1');
    expect(isRefreshSessionEligible()).toBe(false);
    expect(getRememberLogin()).toBe(false);

    rememberLoginSession(true, 'admin', undefined);
    expect(isRefreshSessionEligible()).toBe(false);
    expect(getRememberLogin()).toBe(true);
  });

  it('没有浏览器存储时安全降级', () => {
    vi.unstubAllGlobals();
    expect(isRefreshSessionEligible()).toBe(false);
    expect(() => rememberLoginSession(true, 'admin', 'refresh-1')).not.toThrow();
    expect(() => clearRefreshSession()).not.toThrow();
  });
});

describe('parseAuthHash', () => {
  it('解析 SSO 回跳中的访问令牌、刷新令牌与用户名', () => {
    expect(parseAuthHash('#token=access-1&refresh_token=refresh-1&u=admin')).toEqual({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      userName: 'admin',
    });
  });

  it('兼容路由后的认证片段并解码用户名', () => {
    expect(parseAuthHash('#/home#token=access-1&refresh_token=refresh-1&u=%E5%BC%A0%E4%B8%89')).toEqual({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      userName: '张三',
    });
    expect(parseAuthHash('#/home?token=access-1')).toEqual({
      accessToken: 'access-1',
      refreshToken: undefined,
      userName: undefined,
    });
  });

  it('没有访问令牌时返回空对象', () => {
    expect(parseAuthHash('')).toEqual({});
    expect(parseAuthHash('#/home')).toEqual({});
  });
});

describe('createTokenRefreshPolicy', () => {
  it('未建立刷新会话时禁用且不发起刷新请求', async () => {
    const fetchImpl = vi.fn();
    const policy = createTokenRefreshPolicy({
      getAccessToken: () => 'access-old',
      setAccessToken: vi.fn(),
      fetchImpl,
    });

    expect(policy.isEnabled()).toBe(false);
    await expect(policy.refresh()).rejects.toThrow('Refresh session unavailable');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('401 后提交刷新令牌和用户名，更新访问令牌并轮换刷新令牌', async () => {
    rememberLoginSession(true, 'admin', 'refresh-1');
    let accessToken = 'access-old';
    let expireIn: number | undefined;
    const fetchImpl = vi.fn(async (input: string, init?: RequestInit) => {
      expect(input).toBe('/Auth/Refresh');
      expect(init?.method).toBe('POST');
      expect(init?.credentials).toBe('include');
      expect(JSON.parse(String(init?.body))).toEqual({ refreshToken: 'refresh-1', userName: 'admin' });
      return jsonResponse({
        code: 0,
        data: { accessToken: 'access-new', refreshToken: 'refresh-2', expireIn: 3600 },
      });
    });
    const policy = createTokenRefreshPolicy({
      getAccessToken: () => accessToken,
      setAccessToken: (token, seconds) => {
        accessToken = token;
        expireIn = seconds;
      },
      fetchImpl,
    });

    expect(policy.isEnabled()).toBe(true);
    await policy.refresh();

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(accessToken).toBe('access-new');
    expect(expireIn).toBe(3600);
    expect(getRefreshToken()).toBe('refresh-2');
  });

  it('非 JSON、失败状态或业务错误都不更新令牌', async () => {
    rememberLoginSession(true, 'admin', 'refresh-1');
    const setAccessToken = vi.fn();
    for (const response of [
      new Response('<html>login</html>', { status: 200, headers: { 'content-type': 'text/html' } }),
      jsonResponse({ code: 0, data: { accessToken: 'access-new' } }, 500),
      jsonResponse({ code: 401, message: 'expired' }),
    ]) {
      const policy = createTokenRefreshPolicy({
        getAccessToken: () => 'access-old',
        setAccessToken,
        fetchImpl: async () => response,
      });
      await expect(policy.refresh()).rejects.toThrow('Invalid refresh response');
    }
    expect(setAccessToken).not.toHaveBeenCalled();
    expect(getRefreshToken()).toBe('refresh-1');
  });

  it('刷新返回前退出或换登录，迟到的结果不得复活旧会话', async () => {
    rememberLoginSession(true, 'admin', 'refresh-1');
    let release!: (response: Response) => void;
    const setAccessToken = vi.fn();
    const policy = createTokenRefreshPolicy({
      getAccessToken: () => 'access-old',
      setAccessToken,
      fetchImpl: () => new Promise<Response>((resolve) => (release = resolve)),
    });

    const pending = policy.refresh();
    clearRefreshSession();
    release(jsonResponse({ code: 0, data: { accessToken: 'access-new', refreshToken: 'refresh-2' } }));

    await expect(pending).rejects.toThrow('Refresh session changed');
    expect(setAccessToken).not.toHaveBeenCalled();
    expect(getRefreshToken()).toBeNull();
  });
});
