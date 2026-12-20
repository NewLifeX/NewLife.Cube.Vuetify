/**
 * 访问令牌自动续期策略。
 *
 * 交给 @newlifex/cube 的请求层在 401 时调用；刷新通过独立的 fetch 请求，
 * 避免重入当前客户端。刷新结果须同时通过响应校验与会话代数校验。
 */
import type { TokenRefreshOptions } from '@newlifex/cube';
import { languageHeaders } from '@/utils/language';
import { tenantHeaders } from '@/utils/tenant';
import {
  getRefreshGeneration,
  getRefreshToken,
  getRefreshUserName,
  isRefreshSessionEligible,
  setRefreshToken,
} from '@/utils/tokenRefreshState';

/** SSO 回跳地址片段中与登录有关的参数 */
export interface AuthHashParams {
  /** 访问令牌 */
  accessToken?: string;
  /** 刷新令牌 */
  refreshToken?: string;
  /** 刷新请求使用的用户名 */
  userName?: string;
}

/**
 * 从地址片段解析登录凭据，兼容 `#token=...`、`#/home#token=...` 与 `?` 分隔形式。
 *
 * @param hash 地址片段（含前导 # 或缺省）
 * @returns 解析出的凭据；未出现访问令牌时为空对象
 */
export function parseAuthHash(hash: string): AuthHashParams {
  if (!hash) return {};
  const fragment = hash.slice(hash.lastIndexOf('#') + 1);
  const query = fragment.includes('?') ? fragment.slice(fragment.indexOf('?') + 1) : fragment;
  const params = new URLSearchParams(query);
  const accessToken = params.get('token')?.trim();
  if (!accessToken) return {};
  return {
    accessToken,
    refreshToken: params.get('refresh_token') || params.get('refreshToken') || undefined,
    userName: params.get('u') || params.get('userName') || undefined,
  };
}

/** 刷新响应的归一化读取 */
interface RefreshPayload {
  accessToken?: string;
  access_token?: string;
  Token?: string;
  refreshToken?: string;
  refresh_token?: string;
  RefreshToken?: string;
  expireIn?: number;
  expire_in?: number;
  ExpireIn?: number;
}

interface RefreshEnvelope {
  code?: number;
  data?: RefreshPayload | null;
}

/** 可注入的 fetch 形状，便于单测验证请求与响应处理 */
export type RefreshFetch = (input: string, init?: RequestInit) => Promise<Response>;

/** 令牌读写回调与传输实现 */
export interface TokenRefreshPolicyOptions {
  /** 读取当前访问令牌 */
  getAccessToken: () => string | null;
  /** 保存新的访问令牌 */
  setAccessToken: (token: string, expireIn?: number) => void;
  /** 可选传输实现，默认使用全局 fetch */
  fetchImpl?: RefreshFetch;
}

/**
 * 创建共享请求层使用的刷新策略。
 *
 * @param options 访问令牌读写回调与可选传输实现
 * @returns 可传给 createCubeApi 的 tokenRefresh 策略
 */
export function createTokenRefreshPolicy(options: TokenRefreshPolicyOptions): TokenRefreshOptions {
  const doFetch: RefreshFetch =
    options.fetchImpl ?? ((input, init) => fetch(input, init));

  return {
    isEnabled: () => isRefreshSessionEligible(),
    getSessionKey: () => getRefreshGeneration(),
    async refresh(): Promise<void> {
      const generation = getRefreshGeneration();
      const previousToken = options.getAccessToken();
      const refreshToken = getRefreshToken();
      const userName = getRefreshUserName();
      if (!refreshToken || !userName || !isRefreshSessionEligible()) throw new Error('Refresh session unavailable');

      const response = await doFetch('/Auth/Refresh', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...languageHeaders(),
          ...tenantHeaders(),
        },
        body: JSON.stringify({ refreshToken, userName }),
      });

      const contentType = String(response.headers?.get?.('content-type') ?? '');
      if (!response.ok || !/json/i.test(contentType)) throw new Error('Invalid refresh response');

      let body: RefreshEnvelope | null = null;
      try {
        body = (await response.json()) as RefreshEnvelope;
      } catch {
        throw new Error('Invalid refresh response');
      }

      const data = body?.data;
      const token = data?.accessToken ?? data?.access_token ?? data?.Token;
      const nextRefresh = data?.refreshToken ?? data?.refresh_token ?? data?.RefreshToken;
      if (body?.code !== 0 || typeof token !== 'string' || !token) throw new Error('Invalid refresh response');
      if (typeof nextRefresh === 'string' && !nextRefresh) throw new Error('Invalid refresh response');

      // 退出、换用户或取消勾选后，迟到的结果不能复活旧登录。
      if (
        generation !== getRefreshGeneration() ||
        previousToken !== options.getAccessToken() ||
        refreshToken !== getRefreshToken() ||
        !isRefreshSessionEligible()
      ) {
        throw new Error('Refresh session changed');
      }

      options.setAccessToken(token, data?.expireIn ?? data?.expire_in ?? data?.ExpireIn);
      if (typeof nextRefresh === 'string') setRefreshToken(nextRefresh);
    },
  };
}
