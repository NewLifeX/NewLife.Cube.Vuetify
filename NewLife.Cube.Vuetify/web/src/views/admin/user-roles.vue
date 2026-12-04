<template>
  <div class="cube-page">
    <v-card class="cube-card">
      <v-card-title class="d-flex flex-wrap align-center ga-3">
        <v-icon icon="mdi-account-cog-outline" />
        <span class="cube-card-title">{{ t('用户角色分配') }}</span>
        <v-spacer />
        <v-btn variant="outlined" prepend-icon="mdi-shield-key-outline" @click="router.push('/admin/role-permission')">
          {{ t('角色权限') }}
        </v-btn>
      </v-card-title>
      <v-divider />
      <v-card-text>
        <div class="d-flex flex-wrap align-center ga-2 mb-3">
          <v-text-field
            v-model="keyword"
            :label="t('关键字')"
            :placeholder="t('请输入关键字')"
            prepend-inner-icon="mdi-magnify"
            variant="outlined"
            density="comfortable"
            hide-details
            clearable
            class="user-filter"
            @keydown.enter.prevent="reload"
          />
          <v-btn color="primary" prepend-icon="mdi-magnify" :loading="loading" @click="reload">{{ t('搜索') }}</v-btn>
          <v-btn variant="outlined" prepend-icon="mdi-refresh" :loading="loading" @click="load">{{ t('刷新') }}</v-btn>
        </div>

        <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mb-3">
          {{ error }}
          <template #append>
            <v-btn size="small" variant="text" @click="load">{{ t('重试') }}</v-btn>
          </template>
        </v-alert>

        <v-data-table :headers="headers" :items="users" :loading="loading" item-value="id" hide-default-footer class="cube-scroll">
          <template #item.roleName="{ item }">
            <span>{{ item.roleName || '—' }}</span>
          </template>
          <template #item.enable="{ item }">
            <v-chip size="small" variant="tonal" :color="item.enable ? 'success' : 'default'">
              {{ item.enable ? t('是') : t('否') }}
            </v-chip>
          </template>
          <template #item.actions="{ item }">
            <v-btn size="small" variant="text" color="primary" prepend-icon="mdi-account-cog" @click="openAssign(item)">
              {{ t('用户角色') }}
            </v-btn>
          </template>
          <template #bottom>
            <div class="d-flex flex-wrap justify-end align-center pa-2 ga-3">
              <span class="cube-caption">{{ t('共 {count} 条', { count: total }) }}</span>
              <v-pagination v-model="pageIndex" :length="totalPages" density="compact" :total-visible="5" @update:model-value="load" />
            </div>
          </template>
        </v-data-table>
      </v-card-text>
    </v-card>

    <v-dialog v-model="assignVisible" max-width="520" persistent>
      <v-card>
        <v-card-title>{{ t('用户角色分配') }} — {{ current?.name }}</v-card-title>
        <v-card-text>
          <v-alert v-if="assignError" type="error" variant="tonal" density="compact" class="mb-3">{{ assignError }}</v-alert>
          <v-select
            v-model="primaryRoleId"
            :items="roles"
            item-title="label"
            item-value="id"
            :label="t('主角色')"
            variant="outlined"
            density="comfortable"
            hide-details
            class="mb-3"
          />
          <v-select
            v-model="roleIds"
            :items="groupRoles"
            item-title="label"
            item-value="id"
            :label="t('角色组')"
            variant="outlined"
            density="comfortable"
            hide-details
            multiple
            chips
            closable-chips
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="assignVisible = false">{{ t('取消') }}</v-btn>
          <v-btn color="primary" :loading="assignSaving" @click="saveAssign">{{ t('保存') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import cubeApi from '@/api';
import { errorMessage, describeError } from '@/utils/errors';
import { toast } from '@/utils/toast';
import { t } from '@/i18n';

interface RoleOption {
  id: number;
  label: string;
}

interface UserRow {
  id: number;
  name: string;
  displayName?: string;
  roleId?: number;
  roleName?: string;
  roleIds?: string;
  enable?: boolean;
}

const router = useRouter();
const users = ref<UserRow[]>([]);
const total = ref(0);
const pageIndex = ref(1);
const pageSize = 20;
const keyword = ref('');
const loading = ref(false);
const error = ref('');

const roles = ref<RoleOption[]>([]);
const assignVisible = ref(false);
const assignSaving = ref(false);
const assignError = ref('');
const current = ref<UserRow | null>(null);
const primaryRoleId = ref<number | null>(null);
const roleIds = ref<number[]>([]);

const headers = computed(() => [
  { title: t('用户名'), key: 'name', sortable: false },
  { title: t('昵称'), key: 'displayName', sortable: false },
  { title: t('主角色'), key: 'roleName', width: 160, sortable: false },
  { title: t('启用'), key: 'enable', width: 100, sortable: false },
  { title: t('操作'), key: 'actions', width: 180, align: 'end' as const, sortable: false },
]);

const totalPages = computed(() => Math.ceil(total.value / pageSize) || 1);
const groupRoles = computed(() => roles.value.filter((item) => item.id !== primaryRoleId.value));

async function loadRoles() {
  try {
    const res = await cubeApi.page.getList<Record<string, unknown>>('/Admin/Role', {
      pageIndex: 1,
      pageSize: 200,
      sort: 'Id',
    });
    const rows = Array.isArray(res.data) ? res.data : [];
    roles.value = rows
      .map((row) => ({ id: Number(row.id ?? row.Id ?? 0), label: String(row.name ?? row.Name ?? '') }))
      .filter((item) => item.id > 0);
  } catch {
    roles.value = [];
  }
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const res = await cubeApi.page.getList<Record<string, unknown>>('/Admin/User', {
      pageIndex: pageIndex.value,
      pageSize,
      q: keyword.value.trim() || undefined,
      sort: 'Id',
      desc: true,
    });
    const rows = Array.isArray(res.data) ? res.data : [];
    users.value = rows.map((row) => ({
      id: Number(row.id ?? row.Id ?? 0),
      name: String(row.name ?? row.Name ?? ''),
      displayName: String(row.displayName ?? row.DisplayName ?? ''),
      roleId: Number(row.roleId ?? row.RoleId ?? 0) || undefined,
      roleName: String(row.roleName ?? row.RoleName ?? ''),
      roleIds: String(row.roleIds ?? row.RoleIds ?? ''),
      enable: row.enable === true || row.Enable === true,
    }));
    total.value = Number(res.page?.totalCount ?? rows.length) || rows.length;
  } catch (ex) {
    const info = describeError(ex, t('加载失败'));
    error.value = info.status === 403 ? t('无权访问该资源') : info.detail;
    users.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
}

function reload() {
  pageIndex.value = 1;
  void load();
}

function openAssign(row: UserRow) {
  current.value = row;
  primaryRoleId.value = row.roleId ?? null;
  roleIds.value = (row.roleIds ?? '')
    .split(',')
    .map((item) => Number(item.trim()))
    .filter((item) => Number.isFinite(item) && item > 0 && item !== row.roleId);
  assignError.value = '';
  assignVisible.value = true;
}

async function saveAssign() {
  if (!current.value) return;
  assignSaving.value = true;
  assignError.value = '';
  try {
    const payload: Record<string, unknown> = { id: current.value.id };
    if (primaryRoleId.value) payload.roleId = primaryRoleId.value;
    // 角色组以逗号串提交，保持与后端 UserModel.RoleIds 一致
    payload.roleIds = roleIds.value.filter((id) => id !== primaryRoleId.value).join(',');
    const res = await cubeApi.page.update('/Admin/User', payload, current.value.id);
    if (res.code !== 0) throw new Error(res.message || t('保存失败'));
    toast.success(t('保存成功'));
    assignVisible.value = false;
    await load();
  } catch (ex) {
    assignError.value = errorMessage(ex, t('保存失败')).detail;
  } finally {
    assignSaving.value = false;
  }
}

onMounted(async () => {
  await loadRoles();
  await load();
});
</script>

<style scoped>
.user-filter {
  min-width: 240px;
  max-width: 360px;
  flex: 1 1 240px;
}
</style>
