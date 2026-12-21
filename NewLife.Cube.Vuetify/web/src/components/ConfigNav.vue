<template>
  <div class="config-nav">
    <v-chip
      v-for="item in items"
      :key="item.path"
      :color="isActive(item.path) ? 'primary' : undefined"
      :variant="isActive(item.path) ? 'flat' : 'tonal'"
      size="small"
      :prepend-icon="item.icon"
      @click="go(item.path)"
    >
      {{ item.label }}
    </v-chip>
  </div>
</template>

<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router';
import { t } from '@/i18n';

interface ConfigEntry {
  path: string;
  label: string;
  icon: string;
}

const route = useRoute();
const router = useRouter();

/** 6 个单对象配置 + 4 个列表型配置（H-04） */
const items: ConfigEntry[] = [
  { path: '/Admin/Core', label: t('基本设置'), icon: 'mdi-tune' },
  { path: '/Admin/Sys', label: t('系统设置'), icon: 'mdi-cog' },
  { path: '/Admin/Star', label: t('星尘设置'), icon: 'mdi-star-outline' },
  { path: '/Admin/XCode', label: t('数据中间件'), icon: 'mdi-database-cog' },
  { path: '/Admin/Cube', label: t('魔方设置'), icon: 'mdi-cube-outline' },
  { path: '/Admin/Vuetify', label: t('Vuetify 皮肤设置'), icon: 'mdi-palette-outline' },
  { path: '/Admin/SmsConfig', label: t('短信设置'), icon: 'mdi-message-text-outline' },
  { path: '/Admin/MailConfig', label: t('邮件设置'), icon: 'mdi-email-outline' },
  { path: '/Admin/OAuthConfig', label: t('OAuth设置'), icon: 'mdi-shield-account-outline' },
  { path: '/Admin/AccessRule', label: t('访问规则'), icon: 'mdi-lock-check-outline' },
];

function isActive(path: string): boolean {
  const current = route.path.toLowerCase();
  const target = path.toLowerCase();
  return current === target || current.startsWith(`${target}/`);
}

function go(path: string) {
  void router.push(path);
}
</script>

<style scoped>
.config-nav {
  display: flex;
  flex-wrap: wrap;
  gap: var(--cube-sp-2);
}
</style>
