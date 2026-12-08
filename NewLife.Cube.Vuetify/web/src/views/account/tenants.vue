<template>
  <v-container class="tenants-page">
    <v-card max-width="960" class="mx-auto cube-card">
      <v-card-title class="d-flex align-center flex-wrap ga-2">
        {{ t('我的租户') }}
        <v-spacer />
        <v-btn variant="text" @click="router.push('/account/profile')">{{ t('个人资料') }}</v-btn>
        <v-btn variant="outlined" prepend-icon="mdi-refresh" :disabled="loading || switchingId !== null || tenantSwitching" @click="load">{{ t('刷新') }}</v-btn>
      </v-card-title>
      <AccountNav />
      <v-card-text>
        <p class="cube-caption mb-3">{{ t('查看你加入的全部租户，包含停用与不可切换项') }}</p>

        <v-alert v-if="actionError" type="error" variant="tonal" density="compact" class="mb-3" closable @click:close="actionError = ''">
          {{ actionError }}
        </v-alert>

        <div v-if="loading" class="d-flex align-center ga-3 py-8 justify-center" aria-live="polite">
          <v-progress-circular indeterminate size="20" width="2" />
          <span class="cube-caption">{{ t('正在加载租户…') }}</span>
        </div>

        <v-alert v-else-if="error" type="error" variant="tonal" class="mb-0">
          <div class="font-weight-medium">{{ t('资料加载失败') }}</div>
          <div class="mt-1">{{ error }}</div>
          <v-btn class="mt-3" size="small" color="primary" variant="flat" @click="load">{{ t('重试') }}</v-btn>
        </v-alert>

        <template v-else-if="data">
          <v-empty-state
            v-if="!data.enableTenant"
            icon="mdi-domain-off"
            :title="t('未开启多租户')"
            :text="t('联系管理员将你加入租户后即可在此查看')"
          />

          <template v-else>
            <div class="d-flex flex-wrap align-center ga-2 mb-3">
              <span class="cube-caption">{{ t('当前租户') }}：</span>
              <v-chip class="current-tenant" color="primary" variant="tonal" size="small" prepend-icon="mdi-domain">{{ currentName }}</v-chip>
            </div>

            <!-- 本页是 /Auth/Tenants 的专用页，没有后端 /meta 列头可用；列头作为界面文案走词表。
                 词表目前只有 zh-CN 源文与 en-US 译文，其它语言按 i18n 规则回退到 zh-CN 源文，不显示 key。 -->
            <v-table v-if="data.items.length" class="tenant-table" density="comfortable">
              <thead>
                <tr>
                  <th>{{ t('名称') }}</th>
                  <th>{{ t('租户编码') }}</th>
                  <th>{{ t('角色') }}</th>
                  <th>{{ t('状态') }}</th>
                  <th>{{ t('加入时间') }}</th>
                  <th class="text-end">{{ t('操作') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in data.items" :key="item.tenantId" :class="{ 'tenant-row--off': !isMembershipEnabled(item) }">
                  <td>
                    <span class="font-weight-medium">{{ membershipLabel(item) }}</span>
                    <v-chip v-if="isCurrentMembership(item, data.currentTenantId)" class="ms-2" size="x-small" color="success" variant="tonal">
                      {{ t('当前租户') }}
                    </v-chip>
                  </td>
                  <td>{{ item.code || '-' }}</td>
                  <td>{{ item.roleNames || '-' }}</td>
                  <td>
                    <v-chip size="x-small" variant="tonal" :color="isMembershipEnabled(item) ? 'success' : 'warning'">
                      {{ t(membershipStatusKey(item)) }}
                    </v-chip>
                    <div v-if="!isMembershipEnabled(item)" class="cube-caption mt-1">{{ t(membershipDisabledReasonKey(item)) }}</div>
                  </td>
                  <td class="cube-tabular">{{ formatJoinTime(item.joinTime) }}</td>
                  <td class="text-end">
                    <span v-if="isCurrentMembership(item, data.currentTenantId)" class="cube-caption">{{ t('当前租户') }}</span>
                    <v-btn
                      v-else-if="canSwitchMembership(item, data.currentTenantId)"
                      size="small"
                      color="primary"
                      variant="flat"
                      :loading="switchingId === item.tenantId"
                      :disabled="switchingId !== null || tenantSwitching"
                      @click="handleSwitch(item.tenantId)"
                    >
                      {{ t('切换租户') }}
                    </v-btn>
                    <span v-else class="cube-caption">{{ t('不可切换') }}</span>
                  </td>
                </tr>
              </tbody>
            </v-table>
            <v-empty-state v-else icon="mdi-domain" :title="t('暂无租户')" :text="t('联系管理员将你加入租户后即可在此查看')" />

            <!-- SPA-63r：租户列表行要有进入成员管理的入口。普通成员没有 TenantUser 的查看权限，
                 因此多租户下为每条成员关系提供入口，实际进入后由服务端授权校验。 -->
            <div class="tenant-members mt-4 pt-4">
              <div class="d-flex align-center flex-wrap ga-2 mb-2">
                <v-icon icon="mdi-account-multiple-outline" size="18" />
                <span class="font-weight-medium">{{ t('成员管理') }}</span>
                <span class="cube-caption">{{ t('从租户进入成员管理，维护成员关系与角色') }}</span>
              </div>
              <div class="tenant-members__list">
                <v-btn
                  v-for="item in data.items"
                  :key="`members-${item.tenantId}`"
                  size="small"
                  variant="tonal"
                  prepend-icon="mdi-account-multiple"
                  :to="memberHref(item.tenantId)"
                  class="tenant-members__entry"
                >
                  {{ t('进入成员管理') }} · {{ membershipLabel(item) }}
                </v-btn>
              </div>
            </div>

            <div v-if="data.isSystemAdmin" class="admin-console mt-4 pt-4">
              <template v-if="canReturnToAdminConsole(data)">
                <p class="cube-caption mb-2">{{ t('系统管理员可返回管理后台，菜单与数据会随租户刷新') }}</p>
                <v-btn
                  color="primary"
                  variant="flat"
                  :loading="switchingId === 0"
                  :disabled="switchingId !== null || tenantSwitching"
                  @click="handleSwitch(0)"
                >
                  {{ t('返回管理后台') }}
                </v-btn>
              </template>
              <p v-else-if="data.currentTenantId === 0" class="cube-caption">{{ t('当前位于管理后台') }}</p>
            </div>
          </template>
        </template>
      </v-card-text>
    </v-card>
  </v-container>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import AccountNav from '@/components/AccountNav.vue';
import { t } from '@/i18n';
import {
  canReturnToAdminConsole,
  canSwitchMembership,
  formatJoinTime,
  isCurrentMembership,
  isMembershipEnabled,
  isUnauthorizedError,
  membershipDisabledReasonKey,
  membershipLabel,
  membershipStatusKey,
  resolveCurrentTenant,
  tenantErrorMessage,
  type TenantMembershipResult,
} from '@/utils/myTenants';
import { fetchTenantMemberships, switchTenant } from '@/utils/tenantApi';
import { tenantSwitching, TenantSwitchBusyError } from '@/utils/tenantSwitchLock';
import { toast } from '@/utils/toast';
import { useUserStore } from '@/stores/user';

const router = useRouter();
const userStore = useUserStore();
const loading = ref(true);
const error = ref('');
const actionError = ref('');
const switchingId = ref<number | null>(null);
const data = ref<TenantMembershipResult | null>(null);

const currentName = computed(() => {
  const view = resolveCurrentTenant(data.value, userStore.userInfo);
  return view.isAdminConsole ? t('管理后台') : view.name;
});

/**
 * 成员管理入口地址（SPA-63r）：成员页只认路由 tenantId，其余查询参数一律不带。
 *
 * 指向专用成员页 `/Admin/TenantMembers?tenantId=`（通用动态页只会渲染 CRUD 列表，
 * 不支持"按用户模糊搜索加入"与启停/移除保护）；同时带上浏览器实际的 `/Admin/TenantUser`
 * 入口场景由专用页自己的路由处理。
 *
 * @param tenantId 租户编号
 * @returns 成员页路由
 */
function memberHref(tenantId: number): string {
  return `/Admin/TenantMembers?tenantId=${encodeURIComponent(String(tenantId))}`;
}

/** 读取全部成员关系；不分页，超过 10 条也全部可见可切换 */
async function load() {  loading.value = true;
  error.value = '';
  actionError.value = '';
  try {
    data.value = await fetchTenantMemberships();
  } catch (ex) {
    data.value = null;
    // 401 由全局行为回登录页，不再叠加页面错误
    if (!isUnauthorizedError(ex)) error.value = tenantErrorMessage(ex, t('资料加载失败'));
  } finally {
    loading.value = false;
  }
}

/** 切换租户；0=管理后台。成功后整页刷新，菜单与数据由服务端 Cookie 决定的租户重新加载 */
async function handleSwitch(tenantId: number) {
  // 与顶栏切换器共用同一把锁：任一入口切换中，其余入口禁用且重复调用被拒绝
  if (switchingId.value !== null || tenantSwitching.value) return;
  switchingId.value = tenantId;
  actionError.value = '';
  try {
    await switchTenant(tenantId);
    toast.success(t('租户已切换'));
    window.location.reload();
  } catch (ex) {
    if (!(ex instanceof TenantSwitchBusyError) && !isUnauthorizedError(ex)) actionError.value = tenantErrorMessage(ex, t('切换租户失败'));
  } finally {
    switchingId.value = null;
  }
}

onMounted(() => {
  if (!userStore.userInfo) void userStore.fetchUserInfo().catch(() => undefined);
  void load();
});
</script>

<style scoped>
.tenants-page {
  padding-top: 8px;
}
.tenant-row--off {
  opacity: 0.8;
}
.admin-console {
  border-block-start: 1px solid var(--cube-outline-variant);
}
.tenant-members {
  border-block-start: 1px solid var(--cube-outline-variant);
}
.tenant-members__list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--cube-sp-2);
}
.tenant-members__entry {
  justify-content: flex-start;
}
</style>
