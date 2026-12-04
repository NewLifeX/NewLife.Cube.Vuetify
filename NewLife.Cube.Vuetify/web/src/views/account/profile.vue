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
      </v-card-text>
    </v-card>
  </v-container>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import type { UserInfo } from '@newlifex/cube';
import cubeApi from '@/api';
import { useUserStore } from '@/stores/user';
import AccountNav from '@/components/AccountNav.vue';
import { formatDateTime } from '@/utils/format';
import { t } from '@/i18n';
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

onMounted(load);
</script>

<style scoped>
.profile-page {
  padding-top: 8px;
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
