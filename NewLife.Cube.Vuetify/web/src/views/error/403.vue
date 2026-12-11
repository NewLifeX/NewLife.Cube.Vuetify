<template>
  <v-container class="fill-height justify-center status-page">
    <v-card class="cube-card status-card" max-width="620" width="100%">
      <v-card-text class="text-center">
        <v-icon icon="mdi-shield-lock-outline" size="56" :color="'error'" class="mb-2" />
        <div class="cube-page-title">{{ t('没有访问权限') }}</div>
        <div class="cube-caption mt-2">{{ t('您没有访问该页面的权限，请联系管理员开通') }}</div>

        <v-alert v-if="path || tenantHint" type="info" variant="tonal" density="compact" class="mt-4 text-start">
          <!-- 多租户：告诉用户当前租户，便于区分"权限不足"与"进错租户"。
               提示受 TenantDeniedTip 控制，切换入口不受它影响。 -->
          <div v-if="tenantHint">{{ t('当前租户') }}：<span class="cube-mono">{{ tenantHint }}</span></div>
          <div v-if="path">{{ t('申请的页面') }}：<span class="cube-mono">{{ path }}</span></div>
          <div v-if="missing.length" class="mt-1">
            {{ t('缺少权限位') }}：
            <v-chip v-for="flag in missing" :key="flag" size="x-small" variant="tonal" color="error" class="me-1">{{ flag }}</v-chip>
          </div>
        </v-alert>

        <div class="d-flex justify-center ga-2 mt-5 flex-wrap">
          <v-btn v-if="canSwitchTenant" variant="outlined" prepend-icon="mdi-swap-horizontal" @click="router.push('/account/tenants')">{{ t('切换租户') }}</v-btn>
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
import { useUserStore } from '@/stores/user';
import { canSwitchFromDenied, deniedTenantHint } from '@/utils/tenantDenied';

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();

// 多租户：提示与切换入口的判定抽到 utils/tenantDenied（提示受 TenantDeniedTip 控制，
// 切换入口不受它影响，否则关掉提示后用户就没有换租户的出口）
const tenantHint = computed(() => deniedTenantHint(userStore.userInfo));
const canSwitchTenant = computed(() => canSwitchFromDenied(userStore.userInfo));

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
