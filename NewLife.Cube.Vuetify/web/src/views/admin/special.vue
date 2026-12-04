<template>
  <div class="cube-page">
    <v-card class="cube-card">
      <v-card-title class="d-flex align-center ga-3">
        <v-icon icon="mdi-tools" />
        <span class="cube-card-title">{{ t('系统工具') }}</span>
      </v-card-title>
      <v-card-subtitle>
        {{ t('这些页面没有实体 `/meta` 元数据，按各自控制器接口独立实现；其余实体页继续走通用 `/meta` 渲染。') }}
      </v-card-subtitle>
      <v-divider />
      <v-card-text>
        <v-row density="compact">
          <v-col v-for="item in entries" :key="item.path" cols="12" sm="6" md="4">
            <v-card class="entry cube-card" variant="tonal" @click="go(item.path)">
              <v-card-text class="d-flex align-center ga-3">
                <v-icon :icon="item.icon" size="28" color="primary" />
                <div class="min-width-0">
                  <div class="font-weight-medium">{{ item.label }}</div>
                  <div class="cube-caption">{{ item.desc }}</div>
                </div>
                <v-spacer />
                <v-icon icon="mdi-chevron-right" />
              </v-card-text>
            </v-card>
          </v-col>
        </v-row>

        <v-divider class="my-4" />
        <div class="font-weight-medium mb-2">{{ t('走通用实体页的模型与作业') }}</div>
        <div class="config-nav">
          <v-chip variant="tonal" size="small" prepend-icon="mdi-table-large" @click="go('/Cube/ModelTable')">{{ t('模型') }}</v-chip>
          <v-chip variant="tonal" size="small" prepend-icon="mdi-table-column" @click="go('/Cube/ModelColumn')">{{ t('模型列') }}</v-chip>
          <v-chip variant="tonal" size="small" prepend-icon="mdi-clock-outline" @click="go('/Cube/CronJob')">{{ t('定时作业') }}</v-chip>
          <v-chip variant="tonal" size="small" prepend-icon="mdi-account-details" @click="go('/Admin/User')">{{ t('用户') }}</v-chip>
          <v-chip variant="tonal" size="small" prepend-icon="mdi-shield-account" @click="go('/Admin/Role')">{{ t('角色') }}</v-chip>
        </div>
      </v-card-text>
    </v-card>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router';
import { t } from '@/i18n';

interface Entry {
  path: string;
  label: string;
  icon: string;
  desc: string;
}

const router = useRouter();

const entries: Entry[] = [
  { path: '/admin/db', label: t('数据库'), icon: 'mdi-database', desc: t('连接列表、表/实体统计与压缩') },
  { path: '/admin/lov', label: t('值集'), icon: 'mdi-format-list-bulleted-type', desc: t('枚举与列表值集定义维护') },
  { path: '/admin/widgets', label: t('工作台部件'), icon: 'mdi-view-dashboard-outline', desc: t('部件扫描与启停') },
  { path: '/admin/notify-send', label: t('通知发送'), icon: 'mdi-send-outline', desc: t('按用户/角色/全员发送与记录') },
];

function go(path: string) {
  void router.push(path);
}
</script>

<style scoped>
.entry {
  cursor: pointer;
  height: 100%;
  transition: transform var(--cube-motion), box-shadow var(--cube-motion);
}
.entry:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08) !important;
}
.min-width-0 {
  min-width: 0;
}
.config-nav {
  display: flex;
  flex-wrap: wrap;
  gap: var(--cube-sp-2);
}
</style>
