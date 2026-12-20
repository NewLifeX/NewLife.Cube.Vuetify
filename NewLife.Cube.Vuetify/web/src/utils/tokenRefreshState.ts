/**
 * 访问令牌自动续期的本地会话状态。
 *
 * 刷新资格只由本次成功登录授予，并跨会话保留“记住登录状态”的选择；
 * 退出、换登录或注销时递增 generation 并清除凭据，使迟到的刷新结果失效。
 */
const REMEMBER_KEY = 'cube.vuetify.rememberLogin';
const ELIGIBLE_KEY = 'cube.vuetify.tokenRefreshEligible';
const USER_KEY = 'cube.vuetify.tokenRefreshUser';
const REFRESH_TOKEN_KEY = 'refresh_token';

let generation = 0;

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage ?? null : null;
  } catch {
    return null;
  }
}

/** 是否记住登录状态（跨会话保留用户选择） */
export function getRememberLogin(): boolean {
  return storage()?.getItem(REMEMBER_KEY) === 'true';
}

/** 更新“记住登录状态”选择；取消勾选时立即撤销刷新会话 */
export function setRememberLogin(remember: boolean): void {
  const store = storage();
  if (!store) return;
  store.setItem(REMEMBER_KEY, String(remember));
  if (!remember) clearRefreshSession();
}

/** 读取本地刷新令牌 */
export function getRefreshToken(): string | null {
  return storage()?.getItem(REFRESH_TOKEN_KEY) || null;
}

/** 保存或轮换刷新令牌 */
export function setRefreshToken(token: string): void {
  storage()?.setItem(REFRESH_TOKEN_KEY, token);
}

/** 刷新请求使用的登录用户名（后端要求） */
export function getRefreshUserName(): string | null {
  return storage()?.getItem(USER_KEY) || null;
}

/** 当前登录是否允许在 401 后自动续期 */
export function isRefreshSessionEligible(): boolean {
  const store = storage();
  return (
    !!store &&
    store.getItem(REMEMBER_KEY) === 'true' &&
    store.getItem(ELIGIBLE_KEY) === 'true' &&
    !!getRefreshToken() &&
    !!getRefreshUserName()
  );
}

/** 当前刷新会话代数；用于丢弃换登录/退出之后才返回的旧刷新结果 */
export function getRefreshGeneration(): number {
  return generation;
}

/** 撤销刷新资格与刷新令牌，保留用户对“记住登录状态”的勾选偏好 */
export function clearRefreshSession(): void {
  generation += 1;
  const store = storage();
  if (!store) return;
  store.removeItem(ELIGIBLE_KEY);
  store.removeItem(USER_KEY);
  store.removeItem(REFRESH_TOKEN_KEY);
}

/**
 * 登录成功后记录刷新会话。
 *
 * 必须同时具备勾选“记住登录状态”、用户名和刷新令牌才授予刷新资格。
 *
 * @param remember 用户是否勾选记住登录状态
 * @param userName 登录用户名
 * @param refreshToken 本次登录返回的刷新令牌
 */
export function rememberLoginSession(remember: boolean, userName?: string, refreshToken?: string): void {
  generation += 1;
  const store = storage();
  if (!store) return;
  store.setItem(REMEMBER_KEY, String(remember));
  if (remember && userName && refreshToken) {
    store.setItem(ELIGIBLE_KEY, 'true');
    store.setItem(USER_KEY, userName);
    store.setItem(REFRESH_TOKEN_KEY, refreshToken);
    return;
  }
  store.removeItem(ELIGIBLE_KEY);
  store.removeItem(USER_KEY);
  store.removeItem(REFRESH_TOKEN_KEY);
}
