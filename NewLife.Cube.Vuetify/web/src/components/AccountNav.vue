<template>
  <v-tabs :model-value="current" density="compact" class="account-nav mb-3">
    <v-tab value="profile" prepend-icon="mdi-account-outline" @click="go('/account/profile')">{{ t('个人资料') }}</v-tab>
    <v-tab value="security" prepend-icon="mdi-shield-account-outline" @click="go('/account/security')">{{ t('安全设置') }}</v-tab>
  </v-tabs>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { t } from '@/i18n';

const route = useRoute();
const router = useRouter();

const current = computed(() => (route.path.includes('/security') ? 'security' : 'profile'));

function go(path: string) {
  if (route.path !== path) void router.push(path);
}
</script>

<style scoped>
.account-nav {
  border-block-end: 1px solid var(--cube-outline-variant, rgba(0, 0, 0, 0.08));
}
</style>
