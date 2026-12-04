<template>
  <v-app :theme="appStore.vuetifyTheme" :rtl="rtl">
    <router-view />
    <AppToast />
  </v-app>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from 'vue';
import { useLocale } from 'vuetify';
import { useAppStore } from '@/stores/app';
import AppToast from '@/components/AppToast.vue';
import { applyDarkMode } from '@/utils/theme';
import { isRtl, locale } from '@/i18n';

/** 皮肤语言代码 → Vuetify 组件库语言包代码 */
const VUETIFY_LOCALES: Record<string, string> = {
  'zh-CN': 'zh-Hans',
  'zh-TW': 'zh-Hant',
  'en-US': 'en',
  'ja-JP': 'ja',
  'ko-KR': 'ko',
  'de-DE': 'de',
  'fr-FR': 'fr',
  'es-ES': 'es',
  'pt-PT': 'pt',
  'ru-RU': 'ru',
  'ar-SA': 'ar',
};

const appStore = useAppStore();
/** 当前语言是否从右向左（Vuetify 组件方向随之切换） */
const rtl = computed(() => isRtl(locale.value));

// 组件库内置文案跟随界面语言（分页/日期/表格等）
const { current: vuetifyLanguage } = useLocale();
watch(locale, (value) => (vuetifyLanguage.value = VUETIFY_LOCALES[value] ?? 'en'), { immediate: true });
let stopSystemWatch: (() => void) | null = null;

onMounted(() => {
  // 主题偏好可能来自 localStorage 或系统，挂载时统一应用一次令牌
  applyDarkMode(appStore.darkMode);
  stopSystemWatch = appStore.watchSystem();
});

onBeforeUnmount(() => {
  stopSystemWatch?.();
  stopSystemWatch = null;
});
</script>
