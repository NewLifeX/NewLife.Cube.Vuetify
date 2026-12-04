<template>
  <div class="perm-tree">
    <div v-for="node in nodes" :key="node.id" class="perm-node">
      <div class="perm-row" :class="{ 'is-leaf': !node.children?.length }">
        <div class="perm-name" :style="{ paddingInlineStart: `${depth * 20}px` }">
          <v-btn
            v-if="node.children?.length"
            :icon="expanded.has(node.id) ? 'mdi-chevron-down' : 'mdi-chevron-right'"
            size="x-small"
            variant="text"
            :title="t('展开')"
            @click="toggleExpand(node.id)"
          />
          <span v-else class="perm-indent" />
          <span class="font-weight-medium">{{ node.displayName || node.name }}</span>
          <span v-if="node.displayName && node.name" class="cube-caption ms-2">{{ node.name }}</span>
        </div>

        <div class="perm-flags">
          <template v-if="!node.children?.length">
            <v-checkbox
              v-for="flag in node.flags ?? []"
              :key="flag.value"
              :model-value="hasFlag(granted[node.id], flag.value)"
              :label="flag.name"
              density="compact"
              hide-details
              class="perm-flag"
              @update:model-value="() => emit('toggle', node.id, flag.value)"
            />
            <span v-if="!node.flags?.length" class="cube-caption">-</span>
            <v-divider vertical class="mx-2" />
          </template>
          <div class="perm-quick">
            <v-btn size="x-small" variant="text" color="primary" @click="emit('quick', node.id, 'readonly')">{{ t('只读') }}</v-btn>
            <v-btn size="x-small" variant="text" color="primary" @click="emit('quick', node.id, 'all')">{{ t('全部') }}</v-btn>
            <v-btn size="x-small" variant="text" color="error" @click="emit('quick', node.id, 'none')">{{ t('无权限') }}</v-btn>
          </div>
        </div>
      </div>

      <div v-if="node.children?.length && expanded.has(node.id)" class="perm-children">
        <PermissionTree
          :nodes="node.children"
          :granted="granted"
          :depth="depth + 1"
          @toggle="(id: number, flag: number) => emit('toggle', id, flag)"
          @quick="(id: number, mode: QuickMode) => emit('quick', id, mode)"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { hasFlag, type PermissionNode, type QuickMode } from '@/utils/permission';
import { t } from '@/i18n';

defineOptions({ name: 'PermissionTree' });

const props = defineProps<{
  nodes: PermissionNode[];
  granted: Record<number, number>;
  depth?: number;
}>();

const emit = defineEmits<{
  (e: 'toggle', id: number, flag: number): void;
  (e: 'quick', id: number, mode: QuickMode): void;
}>();

const depth = props.depth ?? 0;
const expanded = ref<Set<number>>(new Set());

// 默认展开一级，避免首次进入看不到子菜单权限
watch(
  () => props.nodes,
  (nodes) => {
    if (depth !== 0) return;
    expanded.value = new Set(nodes.filter((node) => node.children?.length).map((node) => node.id));
  },
  { immediate: true },
);

function toggleExpand(id: number) {
  const next = new Set(expanded.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  expanded.value = next;
}
</script>

<style scoped>
.perm-tree {
  width: 100%;
}
.perm-row {
  display: flex;
  align-items: center;
  gap: var(--cube-sp-3);
  padding: 2px var(--cube-sp-2);
  border-radius: var(--cube-radius);
  min-height: 40px;
}
.perm-row:hover {
  background: rgba(var(--v-theme-on-surface), 0.04);
}
.perm-name {
  flex: 1 1 220px;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: var(--cube-sp-1);
}
.perm-indent {
  display: inline-block;
  width: 28px;
}
.perm-flags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--cube-sp-1);
  justify-content: flex-end;
}
.perm-flag {
  flex: 0 0 auto;
  min-width: 64px;
}
.perm-quick {
  display: flex;
  gap: var(--cube-sp-1);
  flex: 0 0 auto;
}
@media (max-width: 767px) {
  .perm-row {
    flex-direction: column;
    align-items: flex-start;
  }
  .perm-flags {
    justify-content: flex-start;
  }
}
</style>
