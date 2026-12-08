<template>
  <div
    class="cron-editor"
    :class="{ 'cron-editor--disabled': disabled }"
    :data-cron-editor="fieldName || ''"
  >
    <!-- 常用模板：一键套用，当前值命中时高亮 -->
    <div class="cron-editor__presets">
      <v-chip
        v-for="preset in CRON_PRESETS"
        :key="preset.value"
        size="small"
        :color="isActive(preset.value) ? 'primary' : undefined"
        :variant="isActive(preset.value) ? 'flat' : 'tonal'"
        class="cron-editor__preset"
        @click="applyPreset(preset.value)"
      >
        {{ t(preset.key) }}
      </v-chip>
    </div>

    <!-- 六段输入：秒 分 时 日 月 周 -->
    <div class="cron-editor__segments">
      <div v-for="(segment, index) in CRON_SEGMENTS" :key="segment" class="cron-editor__segment">
        <label class="cron-editor__label">{{ t(SEGMENT_LABELS[segment]) }}</label>
        <v-text-field
          :model-value="segments[index]"
          :placeholder="CRON_RANGES[segment]"
          :disabled="disabled"
          variant="outlined"
          density="compact"
          hide-details
          class="cron-editor__input"
          @update:model-value="(value: string) => onSegmentInput(index, value)"
        />
      </div>
    </div>

    <!-- 原始表达式：可整体粘贴，提交前把星期缩写归一为数字 -->
    <v-text-field
      :model-value="text"
      :label="t('Cron 表达式')"
      :placeholder="t('秒 分 时 日 月 周，如 0 0 9 * * *')"
      :disabled="disabled"
      variant="outlined"
      density="comfortable"
      hide-details
      prepend-inner-icon="mdi-clock-outline"
      class="cron-editor__raw"
      @update:model-value="onRawInput"
    />

    <!-- 人话预览 / 段数提示 -->
    <p v-if="summary" class="cron-editor__summary">{{ summary }}</p>
    <p v-else-if="text.trim() && !complete" class="cron-editor__warning">{{ incompleteHint }}</p>
  </div>
</template>

<script setup lang="ts">
/**
 * Cron 表达式编辑器（六段：秒 分 时 日 月 周）— SPA-34r。
 *
 * 后端把 Cron 字段标为 `itemType=cron`，表单字段渲染器直接复用本组件：
 * - 六段输入，逐段自由编辑；
 * - 常用模板一键套用；
 * - 把当前表达式翻译成人话；
 * - 星期允许 `MON` 等英文缩写，提交前统一替换为数字（后端提交前也会归一）；
 * - 段数不足给出提示，不把半截表达式当成合法值。
 */
import { computed, ref, watch } from 'vue';
import { t } from '@/i18n';
import {
  CRON_PRESETS,
  CRON_RANGES,
  CRON_SEGMENTS,
  cronIncompleteHint,
  describeCron,
  isCompleteCron,
  normalizeCron,
  splitCron,
  type CronSegment,
} from '@/utils/cron';

const props = withDefaults(
  defineProps<{
    modelValue?: string | null;
    /** 字段名：仅用于渲染锚点，便于识别这是 Cron 编辑器 */
    fieldName?: string;
    disabled?: boolean;
    placeholder?: string;
  }>(),
  { modelValue: '', fieldName: '', disabled: false, placeholder: '' },
);

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
}>();

/** 段名 → 界面标签 */
const SEGMENT_LABELS: Record<CronSegment, string> = {
  second: '秒',
  minute: '分',
  hour: '时',
  day: '日',
  month: '月',
  week: '周',
};

const text = ref('');

watch(
  () => props.modelValue,
  (value) => {
    if ((value ?? '') !== text.value) text.value = value ?? '';
  },
  { immediate: true },
);

const segments = computed(() => splitCron(text.value));
const complete = computed(() => isCompleteCron(text.value));
const summary = computed(() => describeCron(text.value));
const incompleteHint = computed(() => cronIncompleteHint(text.value));

function isActive(value: string): boolean {
  return text.value.trim() === value;
}

/** 提交：归一星期缩写后回写 */
function commit(value: string) {
  const next = normalizeCron(value);
  text.value = next;
  emit('update:modelValue', next);
}

function onRawInput(value: string) {
  if (props.disabled) return;
  commit(value ?? '');
}

function onSegmentInput(index: number, value: string) {
  if (props.disabled) return;
  const parts = [...segments.value];
  parts[index] = (value ?? '').trim() || '*';
  commit(parts.join(' '));
}

function applyPreset(value: string) {
  if (props.disabled) return;
  commit(value);
}
</script>

<style scoped>
.cron-editor {
  display: flex;
  flex-direction: column;
  gap: var(--cube-sp-2);
  width: 100%;
}
.cron-editor__presets {
  display: flex;
  flex-wrap: wrap;
  gap: var(--cube-sp-1);
}
.cron-editor__preset {
  cursor: pointer;
}
.cron-editor__segments {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: var(--cube-sp-1);
}
.cron-editor__segment {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.cron-editor__label {
  color: rgb(var(--v-theme-on-surface-variant));
  font-size: var(--cube-fs-caption);
}
.cron-editor__input {
  min-width: 0;
}
.cron-editor__summary {
  margin: 0;
  color: rgb(var(--v-theme-on-surface-variant));
  font-size: var(--cube-fs-caption);
}
.cron-editor__warning {
  margin: 0;
  color: rgb(var(--v-theme-warning));
  font-size: var(--cube-fs-caption);
}
.cron-editor--disabled .cron-editor__preset {
  cursor: not-allowed;
  opacity: 0.6;
}
@media (max-width: 720px) {
  .cron-editor__segments {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
