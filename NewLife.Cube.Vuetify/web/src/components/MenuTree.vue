<template>
  <template v-for="item in menus" :key="itemKey(item)">
    <v-list-group v-if="item.children?.length" :value="'sub-' + item.id">
      <template #activator="{ props }">
        <v-list-item v-bind="props" :prepend-icon="iconOf(item)" :title="item.displayName || item.name" />
      </template>
      <MenuTree :menus="item.children as MenuItem[]" />
    </v-list-group>
    <v-list-item
      v-else
      :value="itemKey(item)"
      :prepend-icon="iconOf(item)"
      :title="item.displayName || item.name"
      @click="onClick(item)"
    />
  </template>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router';
import type { MenuItem } from '@newlifex/cube';
import { resolveMenuIcon } from '@/utils/menu';

defineOptions({ name: 'MenuTree' });

defineProps<{
  menus: MenuItem[];
}>();

const router = useRouter();

function itemKey(item: MenuItem): string {
  return item.url || `menu-${item.id}`;
}

function iconOf(item: MenuItem): string {
  return resolveMenuIcon((item as { icon?: string }).icon);
}

function onClick(item: MenuItem) {
  if (!item.url) return;
  if ((item as { newWindow?: boolean }).newWindow) window.open(item.url, '_blank');
  else void router.push(item.url);
}
</script>
