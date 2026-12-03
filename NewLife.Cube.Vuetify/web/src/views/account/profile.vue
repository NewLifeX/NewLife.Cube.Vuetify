<template>
  <v-container class="profile-page">
    <v-card max-width="960" class="mx-auto">
      <v-card-title class="d-flex align-center">
        个人资料
        <v-spacer />
        <v-btn variant="text" @click="router.push('/home')">返回首页</v-btn>
        <v-btn color="primary" :loading="saving" @click="save">保存</v-btn>
      </v-card-title>
      <v-card-text>
        <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mb-3">{{ error }}</v-alert>

        <div class="avatar-block">
          <v-avatar size="72" color="primary">
            <v-img v-if="form.avatar" :src="form.avatar" alt="" />
            <span v-else class="text-h5 text-white">{{ (form.displayName || form.name || 'U').charAt(0) }}</span>
          </v-avatar>
          <div class="avatar-actions">
            <v-text-field v-model="form.avatar" label="头像地址" variant="outlined" density="comfortable" hide-details class="avatar-input" />
            <v-btn variant="tonal" :loading="uploading" @click="chooseAvatar">上传头像</v-btn>
            <input ref="avatarInput" type="file" accept="image/*" class="hidden-input" @change="onAvatarFile" />
          </div>
        </div>

        <v-row dense>
          <v-col cols="12" sm="6">
            <v-text-field :model-value="form.name" label="用户名" variant="outlined" density="comfortable" disabled />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field :model-value="form.roleName || '-'" label="角色" variant="outlined" density="comfortable" disabled />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field v-model="form.displayName" label="昵称" variant="outlined" density="comfortable" />
          </v-col>
          <v-col cols="12" sm="6">
            <v-select
              v-model="form.sex"
              label="性别"
              :items="sexOptions"
              item-title="label"
              item-value="value"
              variant="outlined"
              density="comfortable"
            />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field v-model="form.mail" label="邮箱" placeholder="请输入邮箱" variant="outlined" density="comfortable" />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field v-model="form.mobile" label="手机" placeholder="请输入手机号" variant="outlined" density="comfortable" />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field v-model="form.birthday" label="生日" type="date" variant="outlined" density="comfortable" />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field :model-value="form.registerTime || '-'" label="注册时间" variant="outlined" density="comfortable" disabled />
          </v-col>
          <v-col cols="12">
            <v-textarea v-model="form.remark" label="备注" variant="outlined" rows="2" auto-grow />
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
import { toast } from '@/utils/toast';

const router = useRouter();
const userStore = useUserStore();
const loading = ref(false);
const saving = ref(false);
const uploading = ref(false);
const error = ref('');
const avatarInput = ref<HTMLInputElement | null>(null);

const sexOptions = [
  { label: '未知', value: 0 },
  { label: '男', value: 1 },
  { label: '女', value: 2 },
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
    applyUser(res.data);
  } catch (ex) {
    error.value = ex instanceof Error ? ex.message : '资料加载失败';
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
    const res = await cubeApi.page.uploadFile('/Admin/User', file, { id: Number(userStore.userInfo?.id ?? 0), title: '头像' });
    const path = res.data?.filePath;
    if (path) {
      form.avatar = String(path);
      toast.success('头像已上传，保存后生效');
    } else {
      toast.error(res.message || '上传失败');
    }
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : '上传失败');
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
      error.value = res.message || '保存失败';
      return;
    }
    toast.success('资料已保存');
    await userStore.fetchUserInfo();
    applyUser(res.data);
  } catch (ex) {
    error.value = ex instanceof Error ? ex.message : '保存失败';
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
