<template>
  <v-menu
    v-model="visible"
    :target="point"
    location="bottom start"
    content-class="tab-context-menu"
    :close-on-content-click="true"
    @update:model-value="onVisibleChange"
  >
    <v-list role="menu" density="compact" min-width="176" class="tab-context-list">
      <v-list-item
        role="menuitem"
        data-action="refresh"
        prepend-icon="mdi-refresh"
        :disabled="!state.refresh"
        :aria-disabled="!state.refresh ? 'true' : undefined"
        @click="select('refresh')"
      >
        <v-list-item-title>{{ t('刷新当前') }}</v-list-item-title>
      </v-list-item>
      <v-divider role="separator" class="my-1" />
      <v-list-item
        role="menuitem"
        data-action="close"
        prepend-icon="mdi-close-box-outline"
        :disabled="!state.close"
        :aria-disabled="!state.close ? 'true' : undefined"
        @click="select('close')"
      >
        <v-list-item-title>{{ t('关闭当前') }}</v-list-item-title>
      </v-list-item>
      <v-list-item
        role="menuitem"
        data-action="close-others"
        prepend-icon="mdi-close-box-multiple-outline"
        :disabled="!state.closeOthers"
        :aria-disabled="!state.closeOthers ? 'true' : undefined"
        @click="select('closeOthers')"
      >
        <v-list-item-title>{{ t('关闭其它') }}</v-list-item-title>
      </v-list-item>
      <v-list-item
        role="menuitem"
        data-action="close-all"
        prepend-icon="mdi-close-box-multiple"
        :disabled="!state.closeAll"
        :aria-disabled="!state.closeAll ? 'true' : undefined"
        @click="select('closeAll')"
      >
        <v-list-item-title>{{ t('关闭全部') }}</v-list-item-title>
      </v-list-item>
    </v-list>
  </v-menu>
</template>

<script setup lang="ts">
/**
 * 页签右键菜单。
 *
 * 右键任意页签（或按 Shift+F10 / 菜单键）打开，动作始终作用于目标页签；
 * 菜单通过 Vuetify 的浮层定位自动避让视口边缘，点击外部或按 Esc 自动关闭。
 */
import { computed, ref } from 'vue';
import type { TabItem } from '@newlifex/cube';
import { t } from '@/i18n';
import { getTabMenuState, type TabMenuAction } from '@/utils/tabMenu';

type MenuEvent = MouseEvent | KeyboardEvent;

const props = defineProps<{
  tabs: TabItem[];
}>();

const emit = defineEmits<{
  (e: 'select', action: TabMenuAction, tab: TabItem): void;
}>();

const visible = ref(false);
const targetId = ref('');
const point = ref<[number, number]>([0, 0]);

const target = computed(() => props.tabs.find((tab) => tab.id === targetId.value) ?? null);
const state = computed(() => getTabMenuState(props.tabs, targetId.value));

/**
 * 打开页签菜单。
 *
 * @param event 触发事件；鼠标右键使用指针坐标，键盘打开时锚定到目标页签底边
 * @param tab 右键目标页签
 */
async function open(event: MenuEvent, tab: TabItem) {
  event.preventDefault();
  event.stopPropagation();
  targetId.value = tab.id;

  const mouse = event as MouseEvent;
  if (event.type === 'contextmenu' && (mouse.clientX || mouse.clientY)) {
    point.value = [mouse.clientX, mouse.clientY];
  } else {
    const rect = (event.currentTarget as HTMLElement | null)?.getBoundingClientRect();
    point.value = rect ? [rect.left + 4, rect.bottom + 4] : [0, 0];
  }

  visible.value = true;
}

function select(action: TabMenuAction) {
  const tab = target.value;
  visible.value = false;
  if (!tab) return;
  emit('select', action, tab);
}

function onVisibleChange(value: boolean) {
  if (!value) targetId.value = '';
}

defineExpose({ open });
</script>

<style scoped>
.tab-context-list {
  padding-block: 4px;
}
</style>
