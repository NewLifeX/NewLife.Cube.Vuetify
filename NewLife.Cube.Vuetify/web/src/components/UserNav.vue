<template>
  <nav
    v-if="model"
    class="user-nav"
    :class="[`user-nav--${model.kind}`, { 'is-loading': targetLoading }]"
    :aria-label="t('用户导航')"
    :aria-busy="targetLoading ? 'true' : undefined"
    data-testid="user-nav"
    :data-user-nav-kind="model.kind"
    :data-target-id="model.kind === 'user' ? model.targetId : undefined"
  >
    <div v-if="model.kind === 'user'" class="user-nav__context">
      <RouterLink
        class="user-nav__back"
        :to="userListPath"
        :title="t('返回用户列表')"
        :aria-label="t('返回用户列表')"
        data-testid="user-nav-back"
      >
        <v-icon icon="mdi-arrow-left" size="18" aria-hidden="true" />
      </RouterLink>
      <span class="user-nav__avatar" aria-hidden="true">{{ targetInitial }}</span>
      <div class="user-nav__copy">
        <span class="user-nav__eyebrow">{{ t('管理员查看') }}</span>
        <strong class="user-nav__title" :title="targetTitle" data-testid="user-nav-target-name">{{ targetTitle }}</strong>
        <span class="user-nav__meta" :title="targetMeta">
          <v-icon v-if="targetLoading" icon="mdi-loading" size="12" class="user-nav__spin" aria-hidden="true" />
          {{ targetMetaText }}
        </span>
      </div>
      <span class="user-nav__id" aria-hidden="true">#{{ model.targetId }}</span>
    </div>
    <div v-else class="user-nav__context user-nav__context--account">
      <span class="user-nav__avatar" aria-hidden="true">{{ accountInitial }}</span>
      <div class="user-nav__copy">
        <span class="user-nav__eyebrow">{{ t('我的账户') }}</span>
        <strong class="user-nav__title">{{ accountName }}</strong>
      </div>
    </div>

    <span class="user-nav__divider" aria-hidden="true" />

    <div class="user-nav__scroll-wrap">
      <div ref="scrollEl" class="user-nav__scroll" :class="{ 'is-faded': canScrollEnd }" @scroll.passive="updateScrollHint">
        <RouterLink
          v-for="item in model.items"
          :key="item.key"
          :to="{ path: item.path, query: item.query }"
          class="user-nav__item"
          :class="{ 'is-active': item.active }"
          :aria-current="item.active ? 'page' : undefined"
          :data-user-nav-key="item.key"
          @click="onNavigate"
        >
          <v-icon :icon="ICONS[item.icon]" size="18" aria-hidden="true" />
          <span>{{ t(item.label) }}</span>
        </RouterLink>
      </div>
    </div>
  </nav>
</template>

<script setup lang="ts">
/**
 * 用户导航（UserNav）— 账户区 / 管理员查看目标用户的统一上下文切换条。
 *
 * - 本人账户：资料 / 账号安全 / 我的租户（enableTenant === true 或当前在租户页时显示）；
 * - 系统管理员查看指定用户：资料详情 / 关联账号 / 令牌 / OAuth 日志 / 操作日志 / 通知记录；
 * - 非系统管理员不能通过查询参数生成指向他人的上下文；
 * - 目标姓名只是导航辅助信息，摘要失败退回「用户 #编号」，不阻塞导航也不持久化。
 *
 * 业务规则在 `utils/userNav.ts`，本组件只负责渲染、目标摘要与滚动提示。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { t } from '@/i18n';
import { useUserStore } from '@/stores/user';
import cubeApi from '@/api';
import { buildUserNavModel, type UserNavIcon } from '@/utils/userNav';

defineOptions({ name: 'UserNav' });

const ICONS: Record<UserNavIcon, string> = {
  user: 'mdi-account-outline',
  detail: 'mdi-account-details-outline',
  lock: 'mdi-shield-account-outline',
  building: 'mdi-domain',
  link: 'mdi-link-variant',
  key: 'mdi-key-outline',
  clock: 'mdi-history',
  document: 'mdi-text-box-outline',
  bell: 'mdi-bell-outline',
};

const route = useRoute();
const userStore = useUserStore();

const model = computed(() =>
  buildUserNavModel({
    path: route.path,
    query: route.query as Record<string, unknown>,
    params: route.params as Record<string, unknown>,
    currentUserId: Number(userStore.userInfo?.id) || 0,
    isSystemAdmin: userStore.userInfo?.isSystemAdmin === true,
    enableTenant: userStore.userInfo?.enableTenant === true,
  }),
);

const userListPath = '/Admin/User';

// ── 目标用户摘要（仅 kind === 'user' 时请求） ──
const targetUser = ref<Record<string, unknown> | null>(null);
const targetLoading = ref(false);
const targetAttempted = ref(false);
let targetRequestSeq = 0;

watch(
  () => (model.value?.kind === 'user' ? model.value.targetId : 0),
  async (targetId) => {
    const seq = ++targetRequestSeq;
    targetUser.value = null;
    targetLoading.value = false;
    targetAttempted.value = false;
    if (!targetId) return;

    targetLoading.value = true;
    try {
      const res = await cubeApi.page.getDetail<Record<string, unknown>>('/Admin/User', targetId);
      if (seq !== targetRequestSeq) return;
      const payload = ((res as { data?: unknown })?.data ?? res) as Record<string, unknown> | null;
      targetUser.value = payload && typeof payload === 'object' ? payload : null;
    } catch {
      // 摘要只是导航辅助信息：403/404/网络失败都退回编号，不阻塞页面。
      if (seq === targetRequestSeq) targetUser.value = null;
    } finally {
      if (seq === targetRequestSeq) {
        targetLoading.value = false;
        targetAttempted.value = true;
        void nextTick(updateScrollHint);
      }
    }
  },
  { immediate: true },
);

const targetTitle = computed(() => {
  const info = targetUser.value;
  const name = String(info?.displayName || info?.name || '').trim();
  if (name) return name;
  return t('用户 #{id}', { id: model.value?.targetId ?? '' });
});

const targetMeta = computed(() => {
  const info = targetUser.value;
  const account = String(info?.name || '').trim();
  const role = String(info?.roleNames || info?.roleName || '').trim();
  return [account ? `@${account}` : '', role].filter(Boolean).join(' · ');
});

const targetMetaText = computed(() => {
  if (targetLoading.value) return t('正在加载用户…');
  if (targetMeta.value) return targetMeta.value;
  if (!targetAttempted.value) return '\u00a0';
  return targetUser.value ? '\u00a0' : t('未找到用户摘要');
});

const targetInitial = computed(() => Array.from(targetTitle.value.trim())[0]?.toUpperCase() || '#');

const accountName = computed(
  () => userStore.displayName || userStore.userInfo?.displayName || userStore.userInfo?.name || t('用户'),
);
const accountInitial = computed(() => Array.from(accountName.value.trim())[0]?.toUpperCase() || 'U');

// ── 横向滚动渐隐提示 ──
const scrollEl = ref<HTMLElement | null>(null);
const canScrollEnd = ref(false);

function updateScrollHint() {
  const el = scrollEl.value;
  if (!el) {
    canScrollEnd.value = false;
    return;
  }
  canScrollEnd.value = el.scrollWidth - el.clientWidth - Math.abs(el.scrollLeft) > 1;
}

/** 当前项被滚出可视区时，仅调整导航容器自身的滚动位置。 */
function revealActiveItem() {
  const el = scrollEl.value;
  if (!el || typeof document !== 'undefined' && document.documentElement.dir === 'rtl') return;
  const active = el.querySelector<HTMLElement>('.is-active');
  if (!active) return;
  const start = active.offsetLeft;
  const end = start + active.offsetWidth;
  if (start < el.scrollLeft) el.scrollLeft = start;
  else if (end > el.scrollLeft + el.clientWidth) el.scrollLeft = end - el.clientWidth;
}

function onNavigate() {
  void nextTick(updateScrollHint);
}

let resizeObserver: ResizeObserver | null = null;

onMounted(() => {
  window.addEventListener('resize', updateScrollHint);
  if (typeof ResizeObserver !== 'undefined' && scrollEl.value) {
    resizeObserver = new ResizeObserver(updateScrollHint);
    resizeObserver.observe(scrollEl.value);
  }
  void nextTick(updateScrollHint);
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    void document.fonts.ready.then(updateScrollHint).catch(() => undefined);
  }
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateScrollHint);
  resizeObserver?.disconnect();
  resizeObserver = null;
});

watch(
  () => [model.value?.kind, model.value?.targetId, route.path, model.value?.items.map((item) => item.key).join(',')],
  () =>
    void nextTick(() => {
      revealActiveItem();
      updateScrollHint();
    }),
  { immediate: true },
);
</script>

<style scoped>
.user-nav {
  display: flex;
  align-items: center;
  gap: var(--cube-sp-3);
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
  margin-block-end: var(--cube-sp-4);
  padding: 8px 10px;
  background: var(--cube-surface);
  border: 1px solid var(--cube-outline-variant);
  border-radius: var(--cube-radius-lg);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
}

.user-nav__context {
  display: flex;
  align-items: center;
  gap: var(--cube-sp-2);
  min-width: 0;
  flex: 0 1 auto;
  padding-inline-end: var(--cube-sp-3);
  border-inline-end: 1px solid var(--cube-outline-variant);
}

.user-nav__back {
  display: inline-grid;
  place-items: center;
  width: 36px;
  height: 36px;
  flex: none;
  border-radius: var(--cube-radius);
  color: var(--cube-on-surface-variant);
  text-decoration: none;
  transition:
    color var(--cube-motion),
    background-color var(--cube-motion);
}

.user-nav__back:hover {
  color: var(--cube-primary);
  background: color-mix(in srgb, var(--cube-primary) 6%, transparent);
}

.user-nav__avatar {
  display: inline-grid;
  place-items: center;
  width: 32px;
  height: 32px;
  flex: none;
  border-radius: var(--cube-radius);
  background: color-mix(in srgb, var(--cube-primary) 10%, transparent);
  color: var(--cube-primary);
  font-size: 13px;
  font-weight: 700;
  line-height: 1;
}

.user-nav__copy {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  line-height: 1.3;
}

.user-nav__eyebrow {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--cube-on-surface-variant);
  font-size: 10.5px;
  letter-spacing: 0.02em;
  white-space: nowrap;
}

.user-nav__title {
  max-width: 220px;
  overflow: hidden;
  color: var(--cube-on-surface);
  font-size: 13px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-nav__meta {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 220px;
  overflow: hidden;
  color: var(--cube-on-surface-variant);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-nav__id {
  display: inline-flex;
  align-items: center;
  flex: none;
  height: 22px;
  padding: 0 7px;
  border-radius: var(--cube-radius-pill);
  background: var(--cube-surface-variant);
  color: var(--cube-on-surface-variant);
  font-family: var(--cube-font-mono);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.user-nav__divider {
  width: 1px;
  height: 28px;
  flex: none;
  background: var(--cube-outline-variant);
}

.user-nav__scroll-wrap {
  position: relative;
  min-width: 0;
  flex: 1 1 auto;
}

.user-nav__scroll {
  display: flex;
  align-items: center;
  gap: 2px;
  min-width: 0;
  overflow-x: auto;
  overflow-y: hidden;
  padding: 2px;
  scrollbar-width: none;
  scroll-snap-type: x proximity;
}

.user-nav__scroll::-webkit-scrollbar {
  display: none;
}

.user-nav__scroll.is-faded {
  mask-image: linear-gradient(to right, #000 calc(100% - 28px), transparent);
}

.user-nav__item {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: none;
  height: 40px;
  padding: 0 var(--cube-sp-3);
  border-radius: var(--cube-radius);
  color: var(--cube-on-surface-variant);
  font-size: 13px;
  font-weight: 500;
  line-height: 1;
  text-decoration: none;
  white-space: nowrap;
  scroll-snap-align: start;
  transition:
    background-color var(--cube-motion),
    color var(--cube-motion);
}

.user-nav__item:hover {
  background: color-mix(in srgb, var(--cube-primary) 6%, transparent);
  color: var(--cube-on-surface);
}

.user-nav__item.is-active {
  background: color-mix(in srgb, var(--cube-primary) 10%, transparent);
  color: var(--cube-primary);
  font-weight: 600;
}

.user-nav__item.is-active::after {
  content: '';
  position: absolute;
  inset-inline: 12px;
  bottom: 2px;
  height: 2px;
  border-radius: 1px;
  background: var(--cube-primary);
}

.user-nav__item:focus-visible,
.user-nav__back:focus-visible {
  outline: 2px solid var(--cube-primary);
  outline-offset: 2px;
}

.user-nav__spin {
  animation: user-nav-spin 1s linear infinite;
}

@keyframes user-nav-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 760px) {
  .user-nav {
    flex-wrap: wrap;
    gap: var(--cube-sp-2);
    margin-block-end: var(--cube-sp-3);
    padding: var(--cube-sp-2);
  }

  .user-nav__context {
    flex: 1 1 100%;
    min-width: 0;
    padding-inline-end: 0;
    border-inline-end: 0;
  }

  .user-nav--account .user-nav__context {
    display: none;
  }

  .user-nav__divider {
    display: none;
  }

  .user-nav__scroll-wrap {
    flex: 1 1 100%;
  }

  .user-nav__title,
  .user-nav__meta {
    max-width: none;
  }

  .user-nav__back {
    width: 44px;
    height: 44px;
  }
}

@media (pointer: coarse) {
  .user-nav__back {
    width: 44px;
    height: 44px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .user-nav__spin {
    animation: none;
  }

  .user-nav__back,
  .user-nav__item {
    transition: none;
  }
}
</style>
