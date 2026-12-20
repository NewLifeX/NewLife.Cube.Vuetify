import '@/styles/global.css';
import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router';
import cubeApi from './api';
import { vuetify } from '@/plugins/vuetify';
import { applyDarkMode, loadDarkMode } from '@/utils/theme';
import { buildLoginLocation, isAuthPath } from '@/utils/redirect';
import { applyDocumentLocale, setLocale } from '@/i18n';
import { loadLanguage } from '@/utils/language';
import { clearRefreshSession, rememberLoginSession } from '@/utils/tokenRefreshState';
import { parseAuthHash } from '@/utils/tokenRefresh';

// SSO 第三方登录回调：后端重定向到 #token=xxx，启动时提取令牌完成自动登录。
// 令牌只在此处从 URL 片段读取一次并立即写入 TokenManager，随后清掉地址栏片段，
// 避免令牌残留在历史记录/Referer 中（J-03）。
const ssoAuth = parseAuthHash(typeof window !== 'undefined' ? window.location.hash : '');
if (ssoAuth.accessToken) {
  if (ssoAuth.refreshToken && ssoAuth.userName) {
    rememberLoginSession(true, ssoAuth.userName, ssoAuth.refreshToken);
  } else {
    clearRefreshSession();
  }
  cubeApi.tokenManager.setToken(ssoAuth.accessToken);
  if (typeof window !== 'undefined' && window.location.hash) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
}

// 界面语言：本地偏好 → 浏览器语言，并同步 <html lang/dir>
setLocale(loadLanguage());
applyDocumentLocale();

applyDarkMode(loadDarkMode());

const app = createApp(App);

app.use(createPinia());
app.use(router);
app.use(vuetify);

// 令牌失效：共享请求层触发 cube:unauthorized，统一回到登录页并保留回跳地址
window.addEventListener('cube:unauthorized', () => {
  clearRefreshSession();
  if (isAuthPath(window.location.pathname)) return;
  const target = buildLoginLocation(window.location.pathname + window.location.search);
  void router.push(target);
});

app.mount('#app');

// 路由就绪后再次清理 SSO 回跳片段：首次 replaceState 可能被路由导航带回 /home#token=…
void router.isReady().then(() => {
  if (!window.location.hash.includes('token=')) return;
  try {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  } catch {
    /* 地址清理失败不影响登录态 */
  }
});
