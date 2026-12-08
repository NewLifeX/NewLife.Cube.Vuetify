<template>
  <div class="cube-page tenant-members">
    <!-- 没有有效租户：明确说明，不白屏 -->
    <v-empty-state
      v-if="tenantId <= 0"
      icon="mdi-domain-off"
      :title="t('请选择租户')"
      :text="t('成员管理需要从租户列表进入，或在地址上带 tenantId')"
    >
      <template #actions>
        <v-btn variant="tonal" :to="`${base}/Admin/Tenant`" prepend-icon="mdi-arrow-left">{{ t('返回租户列表') }}</v-btn>
      </template>
    </v-empty-state>

    <template v-else>
      <header class="page-head">
        <div class="min-w-0">
          <h1 class="cube-page-title">{{ t('成员管理') }}<span v-if="tenantName" class="page-head__tenant" :title="tenantName"> · {{ tenantName }}</span></h1>
          <p class="cube-caption">{{ t('添加成员后可在列表中启停或移除；租户管理员与本人不可移除') }}</p>
        </div>
        <div class="d-flex ga-2 flex-wrap">
          <v-btn variant="text" :to="`${base}/Admin/Tenant`" prepend-icon="mdi-arrow-left">{{ t('返回租户列表') }}</v-btn>
          <v-btn variant="outlined" prepend-icon="mdi-refresh" :loading="loading" @click="load">{{ t('刷新') }}</v-btn>
        </div>
      </header>

      <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mb-3">{{ error }}</v-alert>

      <!-- 按用户模糊搜索后加入（SPA-63r） -->
      <v-card class="cube-card mb-4" variant="outlined">
        <v-card-text class="add-row">
          <UserSearchSelect
            v-model="userId"
            :placeholder="t('按用户模糊搜索后加入')"
            :disabled="acting"
            class="add-row__user"
            data-testid="member-user-search"
          />
          <v-select
            v-model="roleIds"
            :items="roles"
            item-title="name"
            item-value="id"
            :label="t('选择角色（可多选）')"
            multiple
            chips
            closable-chips
            variant="outlined"
            density="comfortable"
            hide-details
            :disabled="acting"
            class="add-row__roles"
          />
          <v-btn color="primary" prepend-icon="mdi-account-plus" :loading="acting" :disabled="!userId" @click="addMember">
            {{ t('加入成员') }}
          </v-btn>
        </v-card-text>
      </v-card>

      <!-- 成员列表：启停 / 移除 -->
      <v-card class="cube-card" variant="outlined">
        <v-data-table
          :headers="headers"
          :items="members"
          :loading="loading"
          item-value="id"
          hide-default-footer
          class="member-table"
          data-testid="member-table"
        >
          <template #item.enable="{ item }">
            <v-chip size="small" :color="item.enable ? 'success' : 'default'" variant="tonal">
              {{ item.enable ? t('启用') : t('停用') }}
            </v-chip>
          </template>
          <template #item.actions="{ item }">
            <div class="d-flex justify-end ga-1">
              <v-btn
                size="small"
                variant="text"
                :disabled="acting || (guardOf(item) === 'admin' && item.enable)"
                :title="guardOf(item) === 'admin' ? t('租户管理员不可停用') : ''"
                @click="toggleMember(item)"
              >
                {{ item.enable ? t('停用') : t('启用') }}
              </v-btn>
              <v-btn
                size="small"
                variant="text"
                color="error"
                :disabled="acting || guardOf(item) !== null"
                :title="guardReasonTitle(item)"
                @click="confirmRemove(item)"
              >
                {{ t('移除') }}
              </v-btn>
              <span v-if="guardOf(item)" class="cube-caption guard-note">{{ guardReasonTitle(item) }}</span>
            </div>
          </template>
          <template #no-data>
            <v-empty-state icon="mdi-account-multiple-outline" :title="t('暂无成员')" :text="t('在上方按用户模糊搜索后加入')" />
          </template>
        </v-data-table>
      </v-card>
    </template>

    <!-- 移除确认 -->
    <v-dialog v-model="removeVisible" max-width="400" persistent>
      <v-card>
        <v-card-title>{{ t('移除成员') }}</v-card-title>
        <v-card-text>{{ t('确定将 {user} 移出该租户？', { user: removeTarget?.userName ?? '' }) }}</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="removeVisible = false">{{ t('取消') }}</v-btn>
          <v-btn color="error" :loading="acting" @click="removeMember">{{ t('移除') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
/**
 * 租户成员管理（SPA-63r）。
 *
 * 入口：我的租户 / 租户列表行 → `/Admin/TenantUser?tenantId={id}`（不走通用 DynamicPage）。
 * 能力：
 * - 按用户模糊搜索后加入（`/Cube/UserSearch?key=`，提交用户编号，`/Admin/TenantUser/AddMember`）；
 * - 启用 / 停用（`/Admin/TenantUser/ToggleMember`）；
 * - 移除（`/Admin/TenantUser/RemoveMember`），租户管理员与本人不可移除。
 *
 * 成员列表按 `tenantId` 分页拉全（接口仍分页，不能只拿第一页当全部）；换租户时旧响应作废。
 */
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import cubeApi from '@/api';
import UserSearchSelect from '@/components/UserSearchSelect.vue';
import { t } from '@/i18n';
import { errorMessage } from '@/utils/errors';
import { toast } from '@/utils/toast';
import { useUserStore } from '@/stores/user';
import {
  createRequestSerial,
  filterTenantRoles,
  hasMemberId,
  memberGuard,
  readPageTotal,
  readRecord,
  readRecordList,
  readTenantId,
  shouldLoadNextPage,
  toMemberRow,
  type TenantMemberRow,
  type TenantRoleOption,
} from '@/utils/tenantMember';
import { resolveListPageHeader } from '@/utils/menu';

const route = useRoute();
const userStore = useUserStore();

/** 站点基址（部署在子路径时由 router 提供） */
const base = computed(() => {
  const configured = (import.meta.env.BASE_URL ?? '/').replace(/\/+$/, '');
  return configured === '' || configured === '/' ? '' : configured;
});

const tenantId = computed(() => readTenantId(route.query as Record<string, unknown>));
const tenantName = ref('');
const managerId = ref(0);
const members = ref<TenantMemberRow[]>([]);
const roles = ref<TenantRoleOption[]>([]);
const loading = ref(false);
const acting = ref(false);
const error = ref('');
const userId = ref<number | undefined>(undefined);
const roleIds = ref<number[]>([]);
const removeVisible = ref(false);
const removeTarget = ref<TenantMemberRow | null>(null);

const selfId = computed(() => Number(userStore.userInfo?.id) || 0);
const serial = createRequestSerial();

/** 页面头：用菜单名（/Cube/MenuTree 的 remark）补齐租户名缺失时的标题 */
const pageHeader = computed(() => resolveListPageHeader(userStore.menus ?? [], route.path));

const headers = computed(() => [
  { title: t('用户'), key: 'userName', sortable: false },
  { title: t('角色'), key: 'roleNames', sortable: false },
  { title: t('状态'), key: 'enable', sortable: false, width: 100 },
  { title: t('加入时间'), key: 'joinedAt', sortable: false, width: 180 },
  { title: t('操作'), key: 'actions', sortable: false, align: 'end' as const, width: 240 },
]);

function guardOf(row: TenantMemberRow): ReturnType<typeof memberGuard> {
  return memberGuard(row.userId, managerId.value, selfId.value);
}

function guardReasonTitle(row: TenantMemberRow): string {
  const guard = guardOf(row);
  if (guard === 'admin') return t('租户管理员不可停用或移除');
  if (guard === 'self') return t('不能移除自己');
  return '';
}

/** 按页拉完当前租户的成员；未取完不算加载完成 */
async function loadAllMembers(id: number, token: number): Promise<Record<string, unknown>[]> {
  const pageSize = 200;
  const rows: Record<string, unknown>[] = [];
  let pageIndex = 1;
  let total: number | null = null;
  while (pageIndex <= 50) {
    if (!serial.isCurrent(token)) return [];
    const res = await cubeApi.page.getList(`/Admin/TenantUser`, { tenantId: id, pageIndex, pageSize });
    if (!serial.isCurrent(token)) return [];
    const chunk = readRecordList(res);
    total = readPageTotal(res) ?? total;
    rows.push(...chunk);
    if (!shouldLoadNextPage(rows.length, chunk.length, pageSize, total)) break;
    pageIndex += 1;
  }
  return rows;
}

async function load() {
  const token = serial.next();
  const id = tenantId.value;
  if (id <= 0) {
    members.value = [];
    tenantName.value = '';
    managerId.value = 0;
    roles.value = [];
    loading.value = false;
    return;
  }
  loading.value = true;
  error.value = '';
  try {
    // 先在数据返回前拿到租户与角色：失败时整体失败，不展示半截数据
    const [tenantRes, roleRes] = await Promise.all([
      cubeApi.client.get(`/Admin/Tenant/${id}`),
      cubeApi.page.getList(`/Admin/Role`, { pageSize: 200 }),
    ]);
    if (!serial.isCurrent(token)) return;
    const tenant = readRecord(tenantRes?.data);
    tenantName.value = String(tenant.name ?? tenant.Name ?? '') || (pageHeader.value?.title ?? '');
    managerId.value = Number(tenant.managerId ?? tenant.ManagerId ?? 0) || 0;
    roles.value = filterTenantRoles(readRecordList(roleRes), tenant.roleIds ?? tenant.RoleIds);
    const rows = await loadAllMembers(id, token);
    if (!serial.isCurrent(token) || tenantId.value !== id) return;
    members.value = rows.map(toMemberRow);
  } catch (ex) {
    if (!serial.isCurrent(token)) return;
    members.value = [];
    error.value = errorMessage(ex, t('加载失败')).detail;
  } finally {
    if (serial.isCurrent(token)) loading.value = false;
  }
}

async function addMember() {
  if (!userId.value) {
    toast.warning(t('请先选择用户'));
    return;
  }
  acting.value = true;
  const token = serial.next();
  try {
    await cubeApi.client.post('/Admin/TenantUser/AddMember', null, {
      params: { tenantId: tenantId.value, userId: userId.value, roleIds: roleIds.value.join(',') },
    });
    if (!serial.isCurrent(token)) return;
    toast.success(t('已加入成员'));
    userId.value = undefined;
    roleIds.value = [];
    // 先释放 acting 再刷新列表：否则表单会一直锁在 loading，后续操作点不动
    acting.value = false;
    await load();
  } catch (ex) {
    if (serial.isCurrent(token)) toast.error(errorMessage(ex, t('加入失败')).detail);
  } finally {
    if (serial.isCurrent(token)) acting.value = false;
  }
}

async function toggleMember(row: TenantMemberRow) {
  if (!hasMemberId(row)) {
    toast.error(t('缺少成员编号，无法操作'));
    return;
  }
  if (guardOf(row) === 'admin' && row.enable) return;
  acting.value = true;
  const token = serial.next();
  try {
    await cubeApi.client.post('/Admin/TenantUser/ToggleMember', null, { params: { id: row.id, enable: !row.enable } });
    if (!serial.isCurrent(token)) return;
    await load();
  } catch (ex) {
    if (serial.isCurrent(token)) toast.error(errorMessage(ex, t('操作失败')).detail);
  } finally {
    if (serial.isCurrent(token)) acting.value = false;
  }
}

function confirmRemove(row: TenantMemberRow) {
  if (!hasMemberId(row) || guardOf(row)) return;
  removeTarget.value = row;
  removeVisible.value = true;
}

async function removeMember() {
  const row = removeTarget.value;
  if (!row || !hasMemberId(row) || guardOf(row)) return;
  acting.value = true;
  const token = serial.next();
  try {
    await cubeApi.client.post('/Admin/TenantUser/RemoveMember', null, { params: { id: row.id } });
    if (!serial.isCurrent(token)) return;
    toast.success(t('已移除成员'));
    removeVisible.value = false;
    await load();
  } catch (ex) {
    if (serial.isCurrent(token)) toast.error(errorMessage(ex, t('移除失败')).detail);
  } finally {
    if (serial.isCurrent(token)) acting.value = false;
  }
}

// 换租户（含 A→B→A）时清掉上一条租户的选择与数据，再整体重载
watch(tenantId, (id, prev) => {
  if (id === prev) return;
  userId.value = undefined;
  roleIds.value = [];
  members.value = [];
  tenantName.value = '';
  managerId.value = 0;
  roles.value = [];
  removeVisible.value = false;
  removeTarget.value = null;
  void load();
});

onMounted(() => {
  if (!userStore.userInfo) void userStore.fetchUserInfo().catch(() => undefined);
  void load();
});
</script>

<style scoped>
.tenant-members {
  display: flex;
  flex-direction: column;
  gap: var(--cube-sp-3);
}
.page-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--cube-sp-2);
}
.page-head__tenant {
  color: rgb(var(--v-theme-on-surface-variant));
}
.add-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--cube-sp-2);
}
.add-row__user {
  flex: 1 1 240px;
  min-width: 200px;
}
.add-row__roles {
  flex: 1 1 220px;
  min-width: 180px;
}
.guard-note {
  align-self: center;
}
@media (max-width: 768px) {
  .add-row {
    flex-direction: column;
    align-items: stretch;
  }
}
</style>
