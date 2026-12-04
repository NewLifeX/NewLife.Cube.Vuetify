<template>
  <v-app :theme="appStore.vuetifyTheme" :rtl="rtl">
    <router-view />
    <AppToast />
  </v-app>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { useAppStore } from '@/stores/app';
import AppToast from '@/components/AppToast.vue';
import { applyDarkMode } from '@/utils/theme';
import { isRtl, locale } from '@/i18n';

const appStore = useAppStore();
/** 当前语言是否从右向左（Vuetify 组件方向随之切换） */
const rtl = computed(() => isRtl(locale.value));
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
