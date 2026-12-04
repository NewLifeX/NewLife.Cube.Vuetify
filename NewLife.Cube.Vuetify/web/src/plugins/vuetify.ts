/**
 * Vuetify 4（MD3）实例。
 *
 * 主题色来自设计令牌（`theme/tokens.ts`），页面不再硬编码颜色；
 * 明暗主题由 `App.vue` 的 `v-app :theme` 切换。
 */
import 'vuetify/styles';
import '@mdi/font/css/materialdesignicons.css';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import { DARK, LIGHT, toVuetifyColors } from '@/theme/tokens';

/** 浅色主题名 */
export const LIGHT_THEME = 'cubeLight';

/** 深色主题名 */
export const DARK_THEME = 'cubeDark';

export const vuetify = createVuetify({
  components,
  directives,
  theme: {
    defaultTheme: LIGHT_THEME,
    themes: {
      [LIGHT_THEME]: { dark: false, colors: toVuetifyColors(LIGHT) },
      [DARK_THEME]: { dark: true, colors: toVuetifyColors(DARK) },
    },
  },
  icons: {
    defaultSet: 'mdi',
  },
});

/** 主题偏好 → Vuetify 主题名 */
export function themeName(dark: boolean): string {
  return dark ? DARK_THEME : LIGHT_THEME;
}
