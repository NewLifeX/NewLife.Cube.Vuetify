import 'vuetify/styles';
import '@mdi/font/css/materialdesignicons.css';
import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import { extractTokenFromHash } from '@newlifex/cube';
import App from './App.vue';
import router from './router';
import cubeApi from './api';
import { applyDarkMode, loadDarkMode } from '@/utils/theme';
import { buildLoginLocation, isAuthPath } from '@/utils/redirect';

// SSO 第三方登录回调：后端重定向到 #token=xxx，启动时提取令牌完成自动登录
const ssoToken = extractTokenFromHash();
if (ssoToken) cubeApi.tokenManager.setToken(ssoToken);

applyDarkMode(loadDarkMode());

const vuetify = createVuetify({
  components,
  directives,
  theme: {
    defaultTheme: loadDarkMode() ? 'dark' : 'light',
    themes: {
      light: {
        colors: {
          primary: '#1867C0',
          secondary: '#5CBBF6',
        },
      },
      dark: {
        colors: {
          primary: '#2196F3',
          secondary: '#424242',
        },
      },
    },
  },
  icons: {
    defaultSet: 'mdi',
  },
});

const app = createApp(App);

app.use(createPinia());
app.use(router);
app.use(vuetify);

// 令牌失效：共享请求层触发 cube:unauthorized，统一回到登录页并保留回跳地址
window.addEventListener('cube:unauthorized', () => {
  if (isAuthPath(window.location.pathname)) return;
  const target = buildLoginLocation(window.location.pathname + window.location.search);
  void router.push(target);
});

app.mount('#app');
