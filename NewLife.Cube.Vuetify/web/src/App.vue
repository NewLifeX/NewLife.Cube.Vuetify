<template>
  <v-app :theme="appStore.darkMode ? 'dark' : 'light'">
    <router-view />
    <AppToast />
  </v-app>
</template>

<script setup lang="ts">
import { useAppStore } from '@/stores/app';
import AppToast from '@/components/AppToast.vue';

const appStore = useAppStore();
</script>
