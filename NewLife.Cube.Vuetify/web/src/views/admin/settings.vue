<template>
  <div class="cube-page">
    <v-card class="cube-card">
      <v-card-title class="d-flex align-center ga-3">
        <v-icon icon="mdi-cog-outline" />
        <span class="cube-card-title">{{ t('设置中心') }}</span>
      </v-card-title>
      <v-card-subtitle>{{ t('6 个单对象配置按元数据表单保存，4 个列表型配置按实体列表维护') }}</v-card-subtitle>
      <v-divider />
      <v-card-text>
        <div class="section-title">{{ t('基本设置') }}</div>
        <v-row density="compact">
          <v-col v-for="item in singleConfigs" :key="item.path" cols="12" sm="6" md="4">
            <v-card class="entry cube-card" variant="tonal" @click="go(item.path)">
              <v-card-text class="d-flex align-center ga-3">
                <v-icon :icon="item.icon" size="28" color="primary" />
                <div class="min-width-0">
                  <div class="font-weight-medium">{{ item.label }}</div>
                  <div class="cube-caption text-truncate">{{ item.desc }}</div>
                </div>
                <v-spacer />
                <v-icon icon="mdi-chevron-right" />
              </v-card-text>
            </v-card>
          </v-col>
        </v-row>

        <div class="section-title mt-4">{{ t('更多配置') }}</div>
        <v-row density="compact">
          <v-col v-for="item in listConfigs" :key="item.path" cols="12" sm="6" md="4">
            <v-card class="entry cube-card" variant="tonal" @click="go(item.path)">
              <v-card-text class="d-flex align-center ga-3">
                <v-icon :icon="item.icon" size="28" color="primary" />
                <div class="min-width-0">
                  <div class="font-weight-medium">{{ item.label }}</div>
                  <div class="cube-caption text-truncate">{{ item.desc }}</div>
                </div>
                <v-spacer />
                <v-icon icon="mdi-chevron-right" />
              </v-card-text>
            </v-card>
          </v-col>
        </v-row>
      </v-card-text>
    </v-card>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router';
import { t } from '@/i18n';

interface ConfigEntry {
  path: string;
  label: string;
  icon: string;
  desc: string;
}

const router = useRouter();

/** 6 个单对象配置（ConfigController，GET {type}/meta 下发 addForm/editForm） */
const singleConfigs: ConfigEntry[] = [
  { path: '/Admin/Core', label: t('基本设置'), icon: 'mdi-tune', desc: t('应用名称、版权、备案与运行参数') },
  { path: '/Admin/Sys', label: t('系统设置'), icon: 'mdi-cog', desc: t('开发模式、日志级别与安全开关') },
  { path: '/Admin/Star', label: t('星尘设置'), icon: 'mdi-star-outline', desc: t('星尘服务地址与节点配置') },
  { path: '/Admin/XCode', label: t('数据中间件'), icon: 'mdi-database-cog', desc: t('SQL 调试、迁移策略与缓存') },
  { path: '/Admin/Cube', label: t('魔方设置'), icon: 'mdi-cube-outline', desc: t('主题、上传限制与安全策略') },
  { path: '/Admin/Vuetify', label: t('Vuetify 皮肤设置'), icon: 'mdi-palette-outline', desc: t('站点默认明暗主题与 Vuetify 专属外观') },
];

/** 4 个列表型配置（实体页，走列表/表单） */
const listConfigs: ConfigEntry[] = [
  { path: '/Admin/SmsConfig', label: t('短信设置'), icon: 'mdi-message-text-outline', desc: t('短信通道与模板') },
  { path: '/Admin/MailConfig', label: t('邮件设置'), icon: 'mdi-email-outline', desc: t('SMTP 与发件账号') },
  { path: '/Admin/OAuthConfig', label: t('OAuth设置'), icon: 'mdi-shield-account-outline', desc: t('第三方登录平台') },
  { path: '/Admin/AccessRule', label: t('访问规则'), icon: 'mdi-lock-check-outline', desc: t('IP 与路径访问控制') },
];

function go(path: string) {
  void router.push(path);
}
</script>

<style scoped>
.section-title {
  font-size: var(--cube-fs-body);
  font-weight: 600;
  margin-bottom: var(--cube-sp-2);
  color: var(--cube-on-surface, inherit);
}
.entry {
  cursor: pointer;
  transition: transform var(--cube-motion), box-shadow var(--cube-motion);
}
.entry:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08) !important;
}
.min-width-0 {
  min-width: 0;
}
</style>
