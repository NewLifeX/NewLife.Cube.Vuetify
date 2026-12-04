<template>
  <v-container class="fill-height justify-center status-page">
    <v-card class="cube-card status-card" max-width="620" width="100%">
      <v-card-text class="text-center">
        <v-icon icon="mdi-shield-lock-outline" size="56" :color="'error'" class="mb-2" />
        <div class="cube-page-title">{{ t('没有访问权限') }}</div>
        <div class="cube-caption mt-2">{{ t('您没有访问该页面的权限，请联系管理员开通') }}</div>

        <v-alert v-if="path" type="info" variant="tonal" density="compact" class="mt-4 text-start">
          <div>{{ t('申请的页面') }}：<span class="cube-mono">{{ path }}</span></div>
          <div v-if="missing.length" class="mt-1">
            {{ t('缺少权限位') }}：
            <v-chip v-for="flag in missing" :key="flag" size="x-small" variant="tonal" color="error" class="me-1">{{ flag }}</v-chip>
          </div>
        </v-alert>

        <div class="d-flex justify-center ga-2 mt-5 flex-wrap">
          <v-btn color="primary" prepend-icon="mdi-home" @click="router.push('/home')">{{ t('返回首页') }}</v-btn>
          <v-btn variant="outlined" prepend-icon="mdi-arrow-left" @click="goBack">{{ t('返回上一页') }}</v-btn>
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

const path = computed(() => (route.query.path as string) || '');
const missing = computed(() => {
  const raw = (route.query.flags as string) || '';
  return raw ? raw.split(',').filter(Boolean) : [];
});

function goBack() {
  if (window.history.length > 1) router.back();
  else void router.push('/home');
}
</script>

<style scoped>
.status-card {
  padding: var(--cube-sp-5);
}
</style>
