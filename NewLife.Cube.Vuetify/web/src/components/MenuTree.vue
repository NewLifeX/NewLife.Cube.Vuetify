<template>
  <template v-for="item in menus" :key="itemKey(item)">
    <v-list-group v-if="item.children?.length" :value="'sub-' + item.id">
      <template #activator="{ props }">
        <v-list-item v-bind="props" :prepend-icon="iconOf(item)" :title="item.displayName || item.name" />
      </template>
      <MenuTree :menus="item.children as MenuItem[]" />
    </v-list-group>
    <v-list-item v-else :value="itemKey(item)" :prepend-icon="iconOf(item)" :title="item.displayName || item.name" @click="onClick(item)">
      <template v-if="item.newWindow" #append>
        <v-icon icon="mdi-open-in-new" size="14" :title="t('新窗口打开')" />
      </template>
    </v-list-item>
  </template>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router';
import type { MenuItem } from '@newlifex/cube';
import { FALLBACK_MENU_ICON, isExternalMenuUrl, normalizeMenuUrl, resolveMenuIconName } from '@/utils/menu';
import { t } from '@/i18n';

defineOptions({ name: 'MenuTree' });

defineProps<{
  menus: MenuItem[];
}>();

const router = useRouter();

function itemKey(item: MenuItem): string {
  return item.url || `menu-${item.id}`;
}

function iconOf(item: MenuItem): string {
  const data = item as { icon?: string };
  // 菜单未配置 icon 时用实体名兜底（Widget / CronJob / Attachment…），避免整列落到同一个兜底图标
  return resolveMenuIconName(data.icon) || resolveMenuIconName(item.name) || FALLBACK_MENU_ICON;
}

function onClick(item: MenuItem) {
  if (!item.url) return;
  const external = isExternalMenuUrl(item.url);
  const target = normalizeMenuUrl(item.url);
  if (item.newWindow || external) window.open(target, '_blank', 'noopener,noreferrer');
  else void router.push(target);
}
</script>
