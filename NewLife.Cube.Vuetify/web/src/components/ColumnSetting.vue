<template>
  <v-menu location="bottom end" :close-on-content-click="false">
    <template #activator="{ props: menuProps }">
      <v-btn v-bind="menuProps" variant="outlined" prepend-icon="mdi-view-column">列设置</v-btn>
    </template>
    <v-card class="column-setting" min-width="280">
      <v-card-title class="d-flex align-center text-body-1 py-2">
        <span>显示列与顺序</span>
        <v-spacer />
        <v-btn size="small" variant="text" color="primary" @click="reset">恢复默认</v-btn>
      </v-card-title>
      <v-divider />
      <div class="column-list">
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
            <v-btn icon="mdi-chevron-up" size="x-small" variant="text" :disabled="index === 0" title="上移" @click="move(index, -1)" />
            <v-btn
              icon="mdi-chevron-down"
              size="x-small"
              variant="text"
              :disabled="index === orderedFields.length - 1"
              title="下移"
              @click="move(index, 1)"
            />
          </div>
        </div>
      </div>
    </v-card>
  </v-menu>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { DataField } from '@newlifex/cube';
import type { ColumnPrefs } from '@/utils/prefs';

const props = defineProps<{
  fields: DataField[];
}>();

const prefs = defineModel<ColumnPrefs>({ required: true });

const emit = defineEmits<{
  (e: 'change', prefs: ColumnPrefs): void;
}>();

const names = ref<string[]>([]);
const hidden = ref<Set<string>>(new Set());

function syncFromPrefs() {
  const order = prefs.value.order?.length ? prefs.value.order : props.fields.map((field) => field.name);
  const byName = new Map(props.fields.map((field) => [field.name.toLowerCase(), field]));
  const ordered: string[] = [];
  for (const name of order) {
    const field = byName.get(name.toLowerCase());
    if (field && !ordered.includes(field.name)) ordered.push(field.name);
  }
  for (const field of props.fields) {
    if (!ordered.includes(field.name)) ordered.push(field.name);
  }
  names.value = ordered;

  const nextHidden = new Set((prefs.value.hidden ?? []).map((name) => name.toLowerCase()));
  for (const field of props.fields) {
    // 元数据默认不可见的列保持隐藏，除非用户显式打开
    if (field.visible === false && !(prefs.value.order ?? []).length) nextHidden.add(field.name.toLowerCase());
  }
  hidden.value = nextHidden;
}

watch(() => props.fields, syncFromPrefs, { immediate: true, deep: false });
watch(prefs, syncFromPrefs, { deep: true });

const orderedFields = computed(() => {
  const byName = new Map(props.fields.map((field) => [field.name, field]));
  return names.value.map((name) => byName.get(name)).filter((field): field is DataField => !!field);
});

function publish() {
  const orders = orderedFields.value.map((field) => field.name);
  const hiddenNames = orderedFields.value.filter((field) => hidden.value.has(field.name.toLowerCase())).map((field) => field.name);
  const next: ColumnPrefs = { order: orders, hidden: hiddenNames };
  emit('change', next);
}

function toggle(name: string, checked: boolean) {
  const key = name.toLowerCase();
  if (checked) hidden.value.delete(key);
  else hidden.value.add(key);
  hidden.value = new Set(hidden.value);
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
  emit('change', { order, hidden: defaultHidden });
  names.value = order;
  hidden.value = new Set(defaultHidden.map((name) => name.toLowerCase()));
}
</script>

<style scoped>
.column-list {
  max-height: 340px;
  overflow-y: auto;
  padding: 4px 8px;
}
.column-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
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
