import { mergeConfig } from 'vite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import base from './vite.config';

const root = import.meta.dirname;
const config = mergeConfig(base, {
  root,
  appType: 'spa',
  // mock E2E 冷启动时依赖优化器会因自动导入 Vuetify 组件二次优化，旧依赖块返回 504；
  // 预包含当前页面实际用到的依赖，避免首屏导航被 Outdated Optimize Dep 打断。
  optimizeDeps: {
      include: [
      '@newlifex/cube',
      '@newlifex/cube/pinia',
      'echarts',
      'marked',
      'pinia',
      'vue',
      'vue-router',
      'vuetify',
      'vuetify/components',
      'vuetify/components/VAlert',
      'vuetify/components/VApp',
      'vuetify/components/VAppBar',
      'vuetify/components/VAutocomplete',
      'vuetify/components/VAvatar',
      'vuetify/components/VBadge',
      'vuetify/components/VBreadcrumbs',
      'vuetify/components/VBtn',
      'vuetify/components/VBtnToggle',
      'vuetify/components/VCard',
      'vuetify/components/VCheckbox',
      'vuetify/components/VChip',
      'vuetify/components/VDataTable',
      'vuetify/components/VDialog',
      'vuetify/components/VDivider',
      'vuetify/components/VEmptyState',
      'vuetify/components/VForm',
      'vuetify/components/VGrid',
      'vuetify/components/VIcon',
      'vuetify/components/VImg',
      'vuetify/components/VLayout',
      'vuetify/components/VList',
      'vuetify/components/VMain',
      'vuetify/components/VMenu',
      'vuetify/components/VNavigationDrawer',
      'vuetify/components/VOverlay',
      'vuetify/components/VPagination',
      'vuetify/components/VProgressCircular',
      'vuetify/components/VProgressLinear',
      'vuetify/components/VRadio',
      'vuetify/components/VRadioGroup',
      'vuetify/components/VSelect',
      'vuetify/components/VSkeletonLoader',
      'vuetify/components/VSwitch',
      'vuetify/components/VTable',
      'vuetify/components/VTabs',
      'vuetify/components/VTextarea',
      'vuetify/components/VTextField',
      'vuetify/components/VTooltip',
      'vuetify/directives',
      'vuetify/locale',
      'vuetify/locale/adapters/vuetify',
      ],
  },
  cacheDir: join(tmpdir(), `cube-vuetify-mock-cache-${process.pid}`),
  server: {
    host: '127.0.0.1',
    port: Number(process.env.MOCK_E2E_PORT || 53900),
    strictPort: true,
  },
});
// Playwright 会拦截所有 API；移除后端代理，避免 /Admin/* 被代理到真实后端或返回 502
config.server = { ...config.server, proxy: undefined };

export default config;
