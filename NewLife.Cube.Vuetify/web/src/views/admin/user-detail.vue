<template>
  <v-container class="user-detail-page" data-testid="user-detail-page">
    <div class="page-head">
      <div class="min-width-0">
        <h1 class="cube-page-title">{{ t('用户详情') }}</h1>
        <p class="cube-caption page-desc">{{ t('管理员查看目标用户的资料摘要与关联数据') }}</p>
      </div>
      <div class="page-actions">
        <v-btn variant="outlined" prepend-icon="mdi-refresh" :loading="loading" :disabled="!userId" @click="load">{{ t('刷新') }}</v-btn>
        <v-btn variant="text" prepend-icon="mdi-account-multiple-outline" to="/Admin/User">{{ t('返回用户列表') }}</v-btn>
      </div>
    </div>

    <v-skeleton-loader v-if="loading && !detail" type="article, table" />

    <v-empty-state
      v-else-if="!userId"
      icon="mdi-account-search-outline"
      :title="t('未指定用户')"
      :text="t('请从用户列表选择要查看的用户')"
      data-testid="user-detail-invalid"
    >
      <template #actions>
        <v-btn color="primary" to="/Admin/User">{{ t('返回用户列表') }}</v-btn>
      </template>
    </v-empty-state>

    <v-empty-state
      v-else-if="error"
      icon="mdi-account-alert-outline"
      :title="error.title"
      :text="error.detail"
      data-testid="user-detail-error"
    >
      <template #actions>
        <v-btn color="primary" variant="flat" prepend-icon="mdi-refresh" @click="load">{{ t('重试') }}</v-btn>
        <v-btn variant="text" to="/Admin/User">{{ t('返回用户列表') }}</v-btn>
      </template>
    </v-empty-state>

    <template v-else-if="detail">
      <v-card class="user-summary-card">
        <v-card-text class="summary">
          <v-avatar size="64" color="primary">
            <v-img v-if="avatarUrl && !avatarFailed" :src="avatarUrl" alt="" @error="avatarFailed = true" />
            <span v-else class="text-headline-small text-white">{{ initial }}</span>
          </v-avatar>
          <div class="summary__body">
            <div class="summary__title-row">
              <h2 class="text-headline-small summary__name" :title="title">{{ title }}</h2>
              <v-chip v-if="online" size="small" color="success" variant="tonal">{{ t('在线') }}</v-chip>
              <v-chip v-if="enabled !== null" size="small" :color="enabled ? 'success' : 'default'" variant="tonal">
                {{ enabled ? t('已启用') : t('已停用') }}
              </v-chip>
            </div>
            <div v-if="subtitle" class="cube-caption summary__subtitle">{{ subtitle }}</div>
          </div>
          <v-chip size="small" variant="tonal" color="primary" class="summary__id" data-testid="user-detail-id">#{{ userId }}</v-chip>
        </v-card-text>
      </v-card>

      <v-card>
        <v-card-title>{{ t('基本资料') }}</v-card-title>
        <v-card-text>
          <dl v-if="detailFields.length" class="detail-grid">
            <div v-for="field in detailFields" :key="field.name" class="detail-item">
              <dt class="cube-caption detail-label">{{ field.displayName || field.name }}</dt>
              <dd class="detail-value">{{ displayValue(field) || '-' }}</dd>
            </div>
          </dl>
          <v-empty-state v-else icon="mdi-information-outline" :title="t('暂无资料字段')" />
        </v-card-text>
      </v-card>
    </template>
  </v-container>
</template>

<script setup lang="ts">
/**
 * 用户详情 — 管理员查看指定用户的资料摘要。
 *
 * 入口：/Admin/User/Detail?Id={id}、/Admin/User/Detail/{id}（Edit 路径复用本页）；
 * 上方 UserNav 负责在资料详情、关联账号、令牌、OAuth 日志、操作日志、通知记录之间切换。
 * 字段名与展示名取 `/Admin/User/meta`，不手写用户字段标签。
 */
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import type { DataField, PageMeta } from '@newlifex/cube';
import cubeApi from '@/api';
import { t } from '@/i18n';
import { describeError } from '@/utils/errors';
import { formatFieldValue, rawFieldValue } from '@/utils/format';
import { resolveTargetUserId } from '@/utils/userNav';

const route = useRoute();

const loading = ref(false);
const detail = ref<Record<string, unknown> | null>(null);
const meta = ref<PageMeta | null>(null);
const error = ref<{ title: string; detail: string } | null>(null);
const avatarFailed = ref(false);
let loadSeq = 0;

const userId = computed(() =>
  resolveTargetUserId({
    path: route.path,
    query: route.query as Record<string, unknown>,
    params: route.params as Record<string, unknown>,
  }),
);

const detailFields = computed<DataField[]>(() => {
  const source = meta.value as (PageMeta & { fields?: { form?: { detail?: DataField[] } } }) | null;
  const raw = (source?.detail ?? source?.fields?.form?.detail ?? []) as DataField[];
  return raw.filter((field) => field?.name && !['avatar', 'avatarimage'].includes(field.name.toLowerCase()));
});

const title = computed(() => {
  const current = detail.value ?? {};
  const name = String(current.displayName || current.name || '').trim();
  return name || t('用户 #{id}', { id: userId.value });
});

const subtitle = computed(() => {
  const current = detail.value ?? {};
  const account = String(current.name || '').trim();
  const role = String(current.roleNames || current.roleName || '').trim();
  const department = String(current.departmentName || '').trim();
  return [account ? `@${account}` : '', role, department].filter(Boolean).join(' · ');
});

const initial = computed(() => Array.from(title.value.trim())[0]?.toUpperCase() || '?');
const avatarUrl = computed(() => {
  const raw = String(detail.value?.avatar || detail.value?.avatarImage || '').trim();
  return raw || (userId.value ? `/Cube/Avatar?id=${userId.value}` : '');
});
const online = computed(() => detail.value?.online === true);
const enabled = computed<boolean | null>(() => {
  const value = detail.value?.enable;
  return typeof value === 'boolean' ? value : null;
});

function displayValue(field: DataField): string {
  return formatFieldValue(field, rawFieldValue(detail.value, field));
}

async function load() {
  const id = userId.value;
  const seq = ++loadSeq;
  error.value = null;
  avatarFailed.value = false;
  if (!id) {
    detail.value = null;
    meta.value = null;
    loading.value = false;
    return;
  }

  loading.value = true;
  try {
    const [metaRes, detailRes] = await Promise.all([
      cubeApi.page.getPage('/Admin/User'),
      cubeApi.page.getDetail<Record<string, unknown>>('/Admin/User', id),
    ]);
    if (seq !== loadSeq) return;
    meta.value = ((metaRes as { data?: PageMeta })?.data ?? null) as PageMeta | null;
    const payload = (detailRes as { data?: Record<string, unknown> })?.data;
    detail.value = payload && typeof payload === 'object' ? payload : null;
    if (!detail.value) {
      error.value = { title: t('用户不存在或已被删除'), detail: t('没有找到编号为 #{id} 的用户', { id }) };
    }
  } catch (ex) {
    if (seq !== loadSeq) return;
    detail.value = null;
    const info = describeError(ex, t('用户详情加载失败'));
    if (info.status === 401 || info.status === 403) {
      error.value = { title: t('没有权限查看该用户'), detail: t('该用户不存在，或你没有查看该用户的权限') };
    } else if (info.status === 404) {
      error.value = { title: t('用户不存在或已被删除'), detail: t('没有找到编号为 #{id} 的用户', { id }) };
    } else {
      error.value = { title: t('用户详情加载失败'), detail: info.detail || info.title };
    }
  } finally {
    if (seq === loadSeq) loading.value = false;
  }
}

watch(
  userId,
  () => {
    void load();
  },
  { immediate: true },
);
</script>

<style scoped>
.user-detail-page {
  padding-top: 0;
}

.page-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--cube-sp-4);
  flex-wrap: wrap;
  margin-bottom: var(--cube-sp-4);
}

.page-desc {
  margin-top: 2px;
}

.page-actions {
  display: flex;
  align-items: center;
  gap: var(--cube-sp-2);
  flex-wrap: wrap;
}

.min-width-0 {
  min-width: 0;
}

.user-summary-card {
  margin-bottom: var(--cube-sp-4);
}

.summary {
  display: flex;
  align-items: center;
  gap: var(--cube-sp-4);
  flex-wrap: wrap;
}

.summary__body {
  flex: 1 1 auto;
  min-width: 0;
}

.summary__title-row {
  display: flex;
  align-items: center;
  gap: var(--cube-sp-2);
  flex-wrap: wrap;
}

.summary__name {
  margin: 0;
  overflow-wrap: anywhere;
}

.summary__subtitle {
  margin-top: 2px;
  overflow-wrap: anywhere;
}

.summary__id {
  flex: none;
  font-variant-numeric: tabular-nums;
}

.detail-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: var(--cube-sp-4) var(--cube-sp-5);
  margin: 0;
}

.detail-item {
  min-width: 0;
}

.detail-label {
  display: block;
  margin-bottom: 2px;
}

.detail-value {
  margin: 0;
  color: var(--cube-on-surface);
  font-size: var(--cube-fs-body);
  line-height: 1.5;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

@media (max-width: 600px) {
  .detail-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--cube-sp-3);
  }
}
</style>
