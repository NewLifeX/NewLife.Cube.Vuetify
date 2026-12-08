<template>
  <v-container class="profile-page">
    <v-card max-width="960" class="mx-auto cube-card">
      <v-card-title class="d-flex align-center">
        {{ t('个人资料') }}
        <v-spacer />
        <v-btn variant="text" @click="router.push('/home')">{{ t('返回首页') }}</v-btn>
        <v-btn color="primary" :loading="saving" @click="save">{{ t('保存') }}</v-btn>
      </v-card-title>
      <AccountNav />
      <v-card-text>
        <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mb-3">{{ error }}</v-alert>

        <div class="avatar-block">
          <v-avatar size="72" color="primary">
            <v-img v-if="form.avatar" :src="form.avatar" alt="" />
            <span v-else class="text-headline-small text-white">{{ (form.displayName || form.name || 'U').charAt(0) }}</span>
          </v-avatar>
          <div class="avatar-actions">
            <v-text-field v-model="form.avatar" :label="t('头像地址')" variant="outlined" density="comfortable" hide-details class="avatar-input" />
            <v-btn variant="tonal" :loading="uploading" @click="chooseAvatar">{{ t('上传头像') }}</v-btn>
            <input ref="avatarInput" type="file" accept="image/*" class="hidden-input" @change="onAvatarFile" />
          </div>
        </div>

        <v-row density="compact" class="mb-2">
          <v-col cols="12" sm="4">
            <div class="cube-caption">{{ t('在线状态') }}</div>
            <v-chip size="small" variant="tonal" :color="info?.online ? 'success' : 'default'" class="mt-1">
              {{ info?.online ? t('在线') : t('离线') }}
            </v-chip>
          </v-col>
          <v-col cols="12" sm="4">
            <div class="cube-caption">{{ t('登录次数') }}</div>
            <div class="cube-tabular">{{ info?.logins ?? '-' }}</div>
          </v-col>
          <v-col cols="12" sm="4">
            <div class="cube-caption">{{ t('上次登录') }}</div>
            <div>{{ formatDateTime(info?.lastLogin, true) || '-' }}</div>
          </v-col>
          <v-col cols="12" sm="4">
            <div class="cube-caption">{{ t('登录地址') }}</div>
            <div class="cube-mono">{{ info?.lastLoginIP || '-' }}</div>
          </v-col>
          <v-col cols="12" sm="4">
            <div class="cube-caption">{{ t('注册时间') }}</div>
            <div>{{ formatDateTime(info?.registerTime, true) || '-' }}</div>
          </v-col>
          <v-col cols="12" sm="4">
            <div class="cube-caption">{{ t('角色') }}</div>
            <div>{{ info?.roleName || '-' }}</div>
          </v-col>
        </v-row>

        <v-row density="compact">
          <v-col cols="12" sm="6">
            <v-text-field :model-value="form.name" :label="t('用户名')" variant="outlined" density="comfortable" disabled />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field :model-value="form.roleName || '-'" :label="t('角色')" variant="outlined" density="comfortable" disabled />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field v-model="form.displayName" :label="t('昵称')" variant="outlined" density="comfortable" />
          </v-col>
          <v-col cols="12" sm="6">
            <v-select
              v-model="form.sex"
              :label="t('性别')"
              :items="sexOptions"
              item-title="label"
              item-value="value"
              variant="outlined"
              density="comfortable"
            />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field v-model="form.mail" :label="t('邮箱')" :placeholder="t('请输入邮箱')" variant="outlined" density="comfortable" />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field v-model="form.mobile" :label="t('手机')" :placeholder="t('请输入手机号')" variant="outlined" density="comfortable" />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field v-model="form.birthday" :label="t('生日')" type="date" variant="outlined" density="comfortable" />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field :model-value="form.registerTime || '-'" :label="t('注册时间')" variant="outlined" density="comfortable" disabled />
          </v-col>
          <v-col cols="12">
            <v-textarea v-model="form.remark" :label="t('备注')" variant="outlined" rows="2" auto-grow />
          </v-col>
        </v-row>

        <!-- 我的租户摘要（SPA-12）：当前租户、成员标签与查看全部入口 -->
        <section v-if="tenantLoading || tenantError || tenantData?.enableTenant" class="tenant-summary mt-4 pt-4">
          <div class="d-flex align-center flex-wrap ga-2 mb-2">
            <h3 class="text-title-medium">{{ t('我的租户') }}</h3>
            <v-spacer />
            <v-btn v-if="tenantData?.enableTenant" size="small" variant="text" color="primary" @click="router.push('/account/tenants')">
              {{ t('查看全部') }}
            </v-btn>
          </div>
          <div v-if="tenantLoading" class="cube-caption">{{ t('正在加载租户…') }}</div>
          <v-alert v-else-if="tenantError" type="error" variant="tonal" density="compact">
            <span>{{ t('资料加载失败') }}：{{ tenantError }}</span>
            <v-btn class="ms-2" size="x-small" variant="outlined" @click="loadTenants">{{ t('重试') }}</v-btn>
          </v-alert>
          <template v-else-if="tenantData?.enableTenant">
            <div class="mb-2">
              <span class="cube-caption">{{ t('当前租户') }}：</span>
              <span class="font-weight-medium current-tenant">{{ tenantCurrentName }}</span>
            </div>
            <div v-if="tenantData.items.length" class="d-flex flex-wrap ga-2">
              <v-chip
                v-for="item in tenantData.items"
                :key="item.tenantId"
                size="small"
                :color="isCurrentMembership(item, tenantData.currentTenantId) ? 'success' : undefined"
                variant="tonal"
              >
                {{ membershipLabel(item) }}
                <template v-if="isCurrentMembership(item, tenantData.currentTenantId)">· {{ t('当前租户') }}</template>
                <template v-if="!isMembershipEnabled(item)">· {{ t('已停用') }}</template>
              </v-chip>
            </div>
            <div v-else class="cube-caption">{{ t('暂无租户') }}</div>
          </template>
        </section>
      </v-card-text>
    </v-card>
  </v-container>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import type { UserInfo } from '@newlifex/cube';
import cubeApi from '@/api';
import { useUserStore } from '@/stores/user';
import AccountNav from '@/components/AccountNav.vue';
import { formatDateTime } from '@/utils/format';
import { t } from '@/i18n';
import {
  isCurrentMembership,
  isMembershipEnabled,
  isUnauthorizedError,
  membershipLabel,
  resolveCurrentTenant,
  tenantErrorMessage,
  type TenantMembershipResult,
} from '@/utils/myTenants';
import { fetchTenantMemberships } from '@/utils/tenantApi';
import { toast } from '@/utils/toast';

const router = useRouter();
const userStore = useUserStore();
const loading = ref(false);
const saving = ref(false);
const uploading = ref(false);
const error = ref('');
const avatarInput = ref<HTMLInputElement | null>(null);
/** 账号概览（G-01）：在线状态/登录次数/上次登录/IP/注册时间 */
const info = ref<UserInfo | null>(null);

/** 租户摘要：与我的租户页同源（GET /Auth/Tenants），失败只在摘要区提示 */
const tenantLoading = ref(false);
const tenantError = ref('');
const tenantData = ref<TenantMembershipResult | null>(null);
const tenantCurrentName = computed(() => {
  const view = resolveCurrentTenant(tenantData.value, userStore.userInfo);
  return view.isAdminConsole ? t('管理后台') : view.name;
});

const sexOptions = [
  { label: t('未知'), value: 0 },
  { label: t('男'), value: 1 },
  { label: t('女'), value: 2 },
];

const form = reactive({
  name: '',
  displayName: '',
  roleName: '',
  sex: 0,
  mail: '',
  mobile: '',
  birthday: '',
  avatar: '',
  remark: '',
  registerTime: '',
});

function applyUser(info: UserInfo | null | undefined) {
  if (!info) return;
  form.name = info.name ?? '';
  form.displayName = info.displayName ?? '';
  form.roleName = info.roleName ?? '';
  form.sex = Number(info.sex ?? 0) || 0;
  form.mail = info.mail ?? '';
  form.mobile = info.mobile ?? '';
  form.birthday = info.birthday && !info.birthday.startsWith('0001') ? String(info.birthday).slice(0, 10) : '';
  form.avatar = info.avatar ?? '';
  form.remark = info.remark ?? '';
  form.registerTime = info.registerTime && !info.registerTime.startsWith('0001') ? String(info.registerTime) : '';
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const res = await cubeApi.user.profile();
    info.value = res.data ?? null;
    applyUser(res.data);
  } catch (ex) {
    error.value = ex instanceof Error ? ex.message : t('资料加载失败');
  } finally {
    loading.value = false;
  }
}

/** 读取租户摘要；401 由全局行为回登录页，不在摘要区叠加提示 */
async function loadTenants() {
  // 已知未开启多租户时不请求，避免给普通站点增加无用调用
  if (userStore.userInfo && userStore.userInfo.enableTenant !== true) return;
  tenantLoading.value = true;
  tenantError.value = '';
  try {
    tenantData.value = await fetchTenantMemberships();
  } catch (ex) {
    tenantData.value = null;
    if (!isUnauthorizedError(ex)) tenantError.value = tenantErrorMessage(ex, t('资料加载失败'));
  } finally {
    tenantLoading.value = false;
  }
}

function chooseAvatar() {
  avatarInput.value?.click();
}

async function onAvatarFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  uploading.value = true;
  try {
    const res = await cubeApi.page.uploadFile('/Admin/User', file, { id: Number(userStore.userInfo?.id ?? 0), title: t('头像') });
    const path = res.data?.filePath;
    if (path) {
      form.avatar = String(path);
      toast.success(t('头像已上传，保存后生效'));
    } else {
      toast.error(res.message || t('上传失败'));
    }
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : t('上传失败'));
  } finally {
    uploading.value = false;
  }
}

async function save() {
  saving.value = true;
  error.value = '';
  try {
    const res = await cubeApi.user.updateProfile({
      id: Number(userStore.userInfo?.id ?? 0),
      displayName: form.displayName,
      sex: form.sex,
      mail: form.mail || null,
      mobile: form.mobile || null,
      birthday: form.birthday || null,
      avatar: form.avatar || null,
      remark: form.remark || null,
    });
    if (res.code !== 0) {
      error.value = res.message || t('保存失败');
      return;
    }
    toast.success(t('资料已保存'));
    await userStore.fetchUserInfo();
    applyUser(res.data);
  } catch (ex) {
    error.value = ex instanceof Error ? ex.message : t('保存失败');
  } finally {
    saving.value = false;
  }
}

onMounted(() => {
  void loadTenants();
  void load();
});
</script>

<style scoped>
.profile-page {
  padding-top: 8px;
}
.tenant-summary {
  border-block-start: 1px solid var(--cube-outline-variant);
}
.avatar-block {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}
.avatar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.avatar-input {
  width: 320px;
  max-width: 100%;
}
.hidden-input {
  display: none;
}
</style>
