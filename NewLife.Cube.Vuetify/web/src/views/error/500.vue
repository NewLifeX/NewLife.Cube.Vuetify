<template>
  <v-container class="fill-height justify-center status-page">
    <v-card class="cube-card status-card" max-width="620" width="100%">
      <v-card-text class="text-center">
        <v-icon icon="mdi-server-network-off" size="56" color="error" class="mb-2" />
        <div class="cube-page-title">{{ t('服务异常') }}</div>
        <div class="cube-caption mt-2">{{ t('服务出现异常，请稍后重试') }}</div>

        <v-alert v-if="detail || traceId" type="error" variant="tonal" density="compact" class="mt-4 text-start">
          <div v-if="detail">{{ detail }}</div>
          <div v-if="traceId" class="mt-1">{{ t('追踪编号') }}：<span class="cube-mono">{{ traceId }}</span></div>
        </v-alert>

        <div class="d-flex justify-center ga-2 mt-5 flex-wrap">
          <v-btn color="primary" prepend-icon="mdi-refresh" @click="retry">{{ t('重试') }}</v-btn>
          <v-btn variant="outlined" prepend-icon="mdi-home" @click="router.push('/home')">{{ t('返回首页') }}</v-btn>
        </div>
      </v-card-text>
    </v-card>
  </v-container>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { t } from '@/i18n';

const route = useRoute();
const router = useRouter();

const detail = computed(() => (route.query.message as string) || '');
const traceId = computed(() => (route.query.traceId as string) || '');

function retry() {
  const redirect = (route.query.redirect as string) || '/home';
  void router.replace(redirect);
}
</script>

<style scoped>
.status-card {
  padding: var(--cube-sp-5);
}
</style>
