<template>
  <v-menu location="bottom end" :close-on-content-click="false">
    <template #activator="{ props: menuProps }">
      <v-btn v-bind="menuProps" variant="outlined" prepend-icon="mdi-view-column">{{ t('列设置') }}</v-btn>
    </template>
    <v-card class="column-setting" min-width="320">
      <v-card-title class="d-flex align-center text-body-large py-2">
        <span>{{ t('显示列与顺序') }}</span>
        <v-spacer />
        <v-btn size="small" variant="text" color="primary" @click="reset">{{ t('恢复默认') }}</v-btn>
      </v-card-title>
      <v-divider />
      <div class="column-list cube-scroll">
        <div v-for="(field, index) in orderedFields" :key="field.name" class="column-row">
          <v-checkbox
            :model-value="!hidden.has(field.name.toLowerCase())"
            :label="field.header || field.displayName || field.name"
            density="compact"
            hide-details
            class="column-check"
            @update:model-value="(v: any) => toggle(field.name, !!v)"
          />
          <div class="column-actions">
            <v-btn
              v-if="!narrow"
              :icon="fixedOf(field.name) === 'left' ? 'mdi-pin' : 'mdi-pin-outline'"
              size="x-small"
              variant="text"
              :color="fixedOf(field.name) === 'left' ? 'primary' : undefined"
              :title="t('固定到左侧')"
              @click="setFixed(field.name, fixedOf(field.name) === 'left' ? null : 'left')"
            />
            <v-btn
              v-if="!narrow"
              :icon="fixedOf(field.name) === 'right' ? 'mdi-pin' : 'mdi-pin-outline'"
              size="x-small"
              variant="text"
              :color="fixedOf(field.name) === 'right' ? 'primary' : undefined"
              :title="t('固定到右侧')"
              @click="setFixed(field.name, fixedOf(field.name) === 'right' ? null : 'right')"
            />
            <v-btn icon="mdi-chevron-up" size="x-small" variant="text" :disabled="index === 0" :title="t('上移')" @click="move(index, -1)" />
            <v-btn
              icon="mdi-chevron-down"
              size="x-small"
              variant="text"
              :disabled="index === orderedFields.length - 1"
              :title="t('下移')"
              @click="move(index, 1)"
            />
          </div>
        </div>
      </div>
      <v-divider />
      <v-card-actions class="py-1">
        <span class="cube-caption">{{ narrow ? t('移动端取消固定列') : t('固定列建议不超过 3 个，便于横向滚动定位') }}</span>
      </v-card-actions>
    </v-card>
  </v-menu>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { DataField } from '@newlifex/cube';
import type { ColumnPrefs } from '@/utils/prefs';
import { t } from '@/i18n';

const props = defineProps<{
  fields: DataField[];
}>();

const prefs = defineModel<ColumnPrefs>({ required: true });

const emit = defineEmits<{
  (e: 'change', prefs: ColumnPrefs): void;
}>();

const names = ref<string[]>([]);
const hidden = ref<Set<string>>(new Set());
const fixed = ref<Record<string, 'left' | 'right'>>({});

/** 移动端取消固定列，避免横向滚动时占满视口 */
const narrow = ref(false);
function syncNarrow() {
  narrow.value = typeof window !== 'undefined' && window.innerWidth < 992;
}

function lower(name: string): string {
  return name.toLowerCase();
}

function syncFromPrefs() {
  const order = prefs.value.order?.length ? prefs.value.order : props.fields.map((field) => field.name);
  const byName = new Map(props.fields.map((field) => [lower(field.name), field]));
  const ordered: string[] = [];
  for (const name of order) {
    const field = byName.get(lower(name));
    if (field && !ordered.includes(field.name)) ordered.push(field.name);
  }
  for (const field of props.fields) {
    if (!ordered.includes(field.name)) ordered.push(field.name);
  }
  names.value = ordered;

  const nextHidden = new Set((prefs.value.hidden ?? []).map((name) => lower(name)));
  for (const field of props.fields) {
    // 元数据默认不可见的列保持隐藏，除非用户显式打开
    if (field.visible === false && !(prefs.value.order ?? []).length) nextHidden.add(lower(field.name));
  }
  hidden.value = nextHidden;

  const nextFixed: Record<string, 'left' | 'right'> = {};
  for (const [name, side] of Object.entries(prefs.value.fixed ?? {})) nextFixed[lower(name)] = side;
  fixed.value = nextFixed;
}

watch(() => props.fields, syncFromPrefs, { immediate: true, deep: false });
watch(prefs, syncFromPrefs, { deep: true });

const orderedFields = computed(() => {
  const byName = new Map(props.fields.map((field) => [field.name, field]));
  return names.value.map((name) => byName.get(name)).filter((field): field is DataField => !!field);
});

function fixedOf(name: string): 'left' | 'right' | undefined {
  return fixed.value[lower(name)];
}

function publish() {
  const next: ColumnPrefs = {
    order: orderedFields.value.map((field) => field.name),
    hidden: orderedFields.value.filter((field) => hidden.value.has(lower(field.name))).map((field) => field.name),
  };
  const fixedNames = orderedFields.value
    .map((field) => field.name)
    .filter((name) => !!fixed.value[lower(name)]);
  if (fixedNames.length) {
    next.fixed = {};
    for (const name of fixedNames) next.fixed[name] = fixed.value[lower(name)]!;
  }
  emit('change', next);
}

function toggle(name: string, checked: boolean) {
  const key = lower(name);
  if (checked) hidden.value.delete(key);
  else hidden.value.add(key);
  hidden.value = new Set(hidden.value);
  publish();
}

function setFixed(name: string, side: 'left' | 'right' | null) {
  const key = lower(name);
  const next = { ...fixed.value };
  if (side) {
    // 同一侧最多 3 列，避免固定区占满视口
    const count = Object.values(next).filter((value) => value === side).length;
    if (!next[key] && count >= 3) return;
    next[key] = side;
  } else delete next[key];
  fixed.value = next;
  publish();
}

function move(index: number, delta: number) {
  const target = index + delta;
  if (target < 0 || target >= names.value.length) return;
  const next = [...names.value];
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item);
  names.value = next;
  publish();
}

function reset() {
  const order = props.fields.map((field) => field.name);
  const defaultHidden = props.fields.filter((field) => field.visible === false).map((field) => field.name);
  fixed.value = {};
  names.value = order;
  hidden.value = new Set(defaultHidden.map((name) => lower(name)));
  emit('change', { order, hidden: defaultHidden });
}

onMounted(() => {
  syncNarrow();
  window.addEventListener('resize', syncNarrow);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', syncNarrow);
});
</script>

<style scoped>
.column-list {
  max-height: 360px;
  overflow-y: auto;
  padding: 4px 8px;
}
.column-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--cube-sp-2);
  padding: 1px 0;
}
.column-check {
  flex: 1;
  min-width: 0;
}
.column-actions {
  display: flex;
  align-items: center;
}
</style>
