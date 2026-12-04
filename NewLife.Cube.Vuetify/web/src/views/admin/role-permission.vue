<template>
  <div class="cube-page">
    <v-card class="cube-card">
      <v-card-title class="d-flex flex-wrap align-center ga-3">
        <v-icon icon="mdi-shield-key-outline" />
        <span class="cube-card-title">{{ t('角色权限') }}</span>
        <v-spacer />
        <v-btn variant="outlined" prepend-icon="mdi-account-cog-outline" @click="router.push('/admin/user-roles')">
          {{ t('用户角色') }}
        </v-btn>
      </v-card-title>
      <v-divider />
      <v-card-text>
        <div class="role-head">
          <v-select
            v-model="roleId"
            :items="roles"
            item-title="label"
            item-value="id"
            :label="t('选择角色')"
            variant="outlined"
            density="comfortable"
            hide-details
            class="role-select"
            :loading="rolesLoading"
            @update:model-value="loadTree"
          />
          <v-btn variant="outlined" prepend-icon="mdi-refresh" :loading="treeLoading" :disabled="!roleId" @click="loadTree">
            {{ t('刷新') }}
          </v-btn>
          <v-btn color="primary" prepend-icon="mdi-content-save" :loading="saving" :disabled="!roleId || !tree.length" @click="save">
            {{ t('保存') }}
          </v-btn>
        </div>

        <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mt-3">
          {{ error }}
          <template #append>
            <v-btn size="small" variant="text" @click="loadTree">{{ t('重试') }}</v-btn>
          </template>
        </v-alert>
        <v-alert v-if="savedTip" type="success" variant="tonal" density="compact" class="mt-3">{{ savedTip }}</v-alert>

        <v-skeleton-loader v-if="treeLoading" type="list-item-three-line@6" class="mt-3" />
        <v-empty-state v-else-if="!roleId" icon="mdi-shield-key-outline" :title="t('选择角色')" :text="t('选择角色后加载权限树')" />
        <v-empty-state v-else-if="!tree.length" icon="mdi-file-tree-outline" :title="t('暂无数据')" />
        <div v-else class="perm-wrap mt-3">
          <PermissionTree :nodes="tree" :granted="granted" @toggle="onToggle" @quick="onQuick" />
        </div>
      </v-card-text>
    </v-card>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import cubeApi from '@/api';
import PermissionTree from '@/components/PermissionTree.vue';
import {
  buildQuickGranted,
  collectSubtreeIds,
  serializePermissions,
  togglePermission,
  type PermissionNode,
  type QuickMode,
} from '@/utils/permission';
import { errorMessage } from '@/utils/errors';
import { toast } from '@/utils/toast';
import { t } from '@/i18n';

interface RoleOption {
  id: number;
  label: string;
}

const router = useRouter();
const roles = ref<RoleOption[]>([]);
const rolesLoading = ref(false);
const roleId = ref<number | null>(null);
const tree = ref<PermissionNode[]>([]);
const granted = ref<Record<number, number>>({});
const treeLoading = ref(false);
const saving = ref(false);
const error = ref('');
const savedTip = ref('');

async function loadRoles() {
  rolesLoading.value = true;
  try {
    const res = await cubeApi.page.getList<Record<string, unknown>>('/Admin/Role', {
      pageIndex: 1,
      pageSize: 200,
      sort: 'Id',
    });
    const rows = Array.isArray(res.data) ? res.data : [];
    roles.value = rows
      .map((row) => ({
        id: Number(row.id ?? row.Id ?? 0),
        label: String(row.name ?? row.Name ?? ''),
      }))
      .filter((item) => item.id > 0);
    if (!roleId.value && roles.value.length) {
      roleId.value = roles.value[0].id;
      await loadTree();
    }
  } catch (ex) {
    error.value = errorMessage(ex, t('加载失败')).detail;
  } finally {
    rolesLoading.value = false;
  }
}

function flattenGranted(nodes: PermissionNode[], map: Record<number, number>) {
  for (const node of nodes) {
    if (node.granted) map[node.id] = node.granted;
    if (node.children?.length) flattenGranted(node.children, map);
  }
}

async function loadTree() {
  if (!roleId.value) return;
  treeLoading.value = true;
  error.value = '';
  savedTip.value = '';
  try {
    const res = await cubeApi.client.get('/Admin/Role/PermissionTree', { params: { roleId: roleId.value } });
    const body = res.data as { code?: number; message?: string; data?: { tree?: PermissionNode[] } };
    if (typeof body?.code === 'number' && body.code !== 0) throw new Error(body.message || t('加载权限树失败'));
    tree.value = body?.data?.tree ?? [];
    const map: Record<number, number> = {};
    flattenGranted(tree.value, map);
    granted.value = map;
  } catch (ex) {
    tree.value = [];
    granted.value = {};
    error.value = errorMessage(ex, t('加载权限树失败')).detail;
  } finally {
    treeLoading.value = false;
  }
}

function onToggle(id: number, flag: number) {
  granted.value = togglePermission(granted.value, id, flag);
}

function onQuick(id: number, mode: QuickMode) {
  const copy = { ...granted.value };
  if (mode === 'none') {
    for (const menuId of collectSubtreeIds(tree.value, id)) delete copy[menuId];
  } else {
    Object.assign(copy, buildQuickGranted(tree.value, id, mode));
  }
  granted.value = copy;
}

async function save() {
  if (!roleId.value) return;
  saving.value = true;
  savedTip.value = '';
  try {
    const permission = serializePermissions(granted.value);
    const res = await cubeApi.client.post('/Admin/Role/SavePermission', { roleId: roleId.value, permission });
    const body = res.data as { code?: number; message?: string };
    if (typeof body?.code === 'number' && body.code !== 0) throw new Error(body.message || t('权限保存失败'));
    savedTip.value = t('权限保存成功');
    toast.success(t('权限保存成功'));
    await loadTree();
  } catch (ex) {
    toast.error(errorMessage(ex, t('权限保存失败')).detail);
  } finally {
    saving.value = false;
  }
}

onMounted(loadRoles);
</script>

<style scoped>
.role-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--cube-sp-2);
}
.role-select {
  min-width: 240px;
  max-width: 360px;
  flex: 1 1 240px;
}
.perm-wrap {
  border: 1px solid var(--cube-outline-variant, rgba(0, 0, 0, 0.08));
  border-radius: var(--cube-radius);
  padding: var(--cube-sp-2);
  max-height: 62vh;
  overflow: auto;
}
</style>
