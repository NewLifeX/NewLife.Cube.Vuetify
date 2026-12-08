<template>
  <!-- 用户/大基数关联（ItemType=user，含 Map 虚拟关联）：远程模糊选择，提交用户编号 -->
  <span v-if="isUserWidget && isUserReadonly" class="text-body-large">{{ userDisplay }}</span>
  <div v-else-if="isUserWidget" class="field-user">
    <UserSearchSelect
      :model-value="value as any"
      :initial-value="initialValue"
      :initial-label="initialLabel"
      :disabled="disabled"
      :placeholder="t('请输入用户名')"
      @update:model-value="(v: any) => emit('update:value', v ?? null)"
    />
    <div v-if="isMappedUserClearBlocked" class="text-body-small text-error mt-1" role="alert">{{ mappedUserClearError }}</div>
  </div>

  <!-- 其它关联表（mapProvider，非用户）：远程模糊选择，提交关联键（SPA-20r） -->
  <div v-else-if="isMapSelectWidget" class="field-map" :data-map-select="field.name">
    <MapSelect
      :field="field"
      :label="label"
      :value="value"
      :initial-label="initialLabel"
      :disabled="disabled"
      @update:value="(v: any) => emit('update:value', v ?? null)"
    />
  </div>

  <!-- 地区级联（ItemType=area/area1~4）：按层级渲染多级下拉，提交最后一级编号 -->
  <div v-else-if="wt === 'area'" class="field-area">
    <v-select
      v-for="(levelOptions, level) in areaOptions"
      :key="level"
      :model-value="areaPath[level] ?? null"
      :items="levelOptions"
      item-title="name"
      item-value="id"
      :label="level === 0 ? t('省份') : t('下级地区')"
      variant="outlined"
      density="comfortable"
      clearable
      hide-details
      :disabled="disabled"
      class="mb-1"
      @update:model-value="(v: any) => onAreaChange(level, v)"
    />
  </div>

  <!-- 时长（ItemType=TimeSpan）：时:分:秒，对外仍是原始存储值 -->
  <div v-else-if="wt === 'timeSpan'" class="field-timespan">
    <v-text-field
      v-for="(part, index) in spanPartsList"
      :key="index"
      :model-value="part.value"
      :label="part.placeholder"
      type="number"
      :min="0"
      :max="part.max"
      :step="part.precision === 3 ? 0.001 : 1"
      variant="outlined"
      density="comfortable"
      hide-details
      :disabled="disabled"
      class="field-timespan__part"
      @update:model-value="(v: any) => onSpanChange(index, v)"
    />
  </div>

  <v-switch
    v-else-if="wt === 'switch'"
    :model-value="!!value"
    :label="label"
    color="primary"
    hide-details
    :disabled="disabled"
    @update:model-value="(v: any) => emit('update:value', v)"
  />

  <!-- 值集 / 字典下拉（包含枚举、LOV 列表、级联枚举） -->
  <v-select
    v-else-if="isSelect"
    :model-value="selectValue"
    :items="filteredOptions"
    item-title="label"
    item-value="value"
    :label="label"
    :multiple="isMulti"
    :chips="isMulti"
    variant="outlined"
    density="comfortable"
    clearable
    hide-details
    :loading="lovLoading"
    :disabled="disabled"
    @update:model-value="(v: any) => emit('update:value', normalizeSelectOut(v))"
  />

  <v-text-field
    v-else-if="wt === 'number' || wt === 'mapInput'"
    :model-value="value ?? ''"
    :label="label"
    type="number"
    :step="precisionOf > 0 ? 10 ** -precisionOf : 1"
    variant="outlined"
    density="comfortable"
    hide-details
    :disabled="disabled"
    @update:model-value="(v: any) => emit('update:value', v === '' || v == null ? '' : Number(v))"
  />

  <!-- Cron 表达式（SPA-34r，itemType=cron）：六段输入 + 模板 + 人话预览，不用纯文本框 -->
  <CronEditor
    v-else-if="isCronWidget"
    :model-value="(value as string) ?? ''"
    :field-name="field.name"
    :disabled="disabled"
    @update:model-value="(v: string) => emit('update:value', v)"
  />

  <v-text-field
    v-else-if="wt === 'datetime' || wt === 'date' || wt === 'time'"
    :model-value="value ?? ''"
    :label="label"
    :type="nativeDateType"
    variant="outlined"
    density="comfortable"
    hide-details
    :disabled="disabled"
    @update:model-value="(v: any) => emit('update:value', v ?? '')"
  />

  <v-textarea
    v-else-if="isTextarea"
    :model-value="value ?? ''"
    :label="label"
    variant="outlined"
    density="comfortable"
    :rows="wt === 'json' ? 5 : 3"
    auto-grow
    hide-details
    :disabled="disabled"
    @update:model-value="(v: any) => emit('update:value', v)"
  >
    <template v-if="wt === 'json'" #append-inner>
      <v-btn size="x-small" variant="text" :disabled="disabled" @click="formatJson">{{ t('格式化') }}</v-btn>
      <v-btn size="x-small" variant="text" :disabled="disabled" @click="compressJson">{{ t('压缩') }}</v-btn>
    </template>
    <template v-else-if="wt === 'markdown' || wt === 'html'" #append-inner>
      <v-btn size="x-small" variant="text" @click="previewVisible = true">{{ t('预览') }}</v-btn>
    </template>
  </v-textarea>

  <v-text-field
    v-else-if="wt === 'password'"
    :model-value="value ?? ''"
    :label="label"
    type="password"
    variant="outlined"
    density="comfortable"
    hide-details
    :disabled="disabled"
    @update:model-value="(v: any) => emit('update:value', v)"
  />

  <v-text-field
    v-else-if="wt === 'color'"
    :model-value="value ?? ''"
    :label="t('颜色值（如 #1867c0）')"
    variant="outlined"
    density="comfortable"
    hide-details
    :disabled="disabled"
    @update:model-value="(v: any) => emit('update:value', v)"
  >
    <template #prepend-inner>
      <span class="field-color-dot" :style="{ background: value || '#000000' }" />
    </template>
  </v-text-field>

  <!-- 图标选择：文本输入 + 候选网格 -->
  <div v-else-if="wt === 'icon'" class="field-icon">
    <v-text-field
      :model-value="value ?? ''"
      :label="label"
      :placeholder="t('选择或输入图标名')"
      variant="outlined"
      density="comfortable"
      hide-details
      :disabled="disabled"
      @update:model-value="(v: any) => emit('update:value', v)"
    >
      <template #prepend-inner>
        <v-icon :icon="resolveIconName(value)" size="18" />
      </template>
    </v-text-field>
    <div class="field-icon__grid">
      <v-btn
        v-for="name in iconOptions()"
        :key="name"
        :icon="name"
        size="x-small"
        variant="text"
        :color="name === value ? 'primary' : undefined"
        :title="name"
        @click="emit('update:value', name)"
      />
    </div>
  </div>

  <!-- 图片 / 附件：字段值即地址，支持上传与预览 -->
  <div v-else-if="wt === 'image' || wt === 'file'" class="field-upload">
    <v-img v-if="wt === 'image' && value" :src="value" width="96" height="96" contain class="field-upload__preview mb-2" alt="" />
    <div class="d-flex align-center ga-2">
      <v-text-field
        :model-value="value ?? ''"
        :label="wt === 'image' ? t('图片地址') : t('附件地址')"
        variant="outlined"
        density="comfortable"
        hide-details
        :disabled="disabled"
        class="flex-grow-1"
        @update:model-value="(v: any) => emit('update:value', v)"
      />
      <v-btn v-if="!disabled" variant="tonal" :loading="uploading" @click="chooseFile">{{ t('上传') }}</v-btn>
      <v-btn v-if="value && wt === 'file'" variant="text" :href="String(value)" target="_blank" rel="noopener noreferrer">{{ t('下载') }}</v-btn>
      <input ref="fileInput" type="file" class="hidden-input" :accept="wt === 'image' ? 'image/*' : undefined" @change="onFileChange" />
    </div>
  </div>

  <span v-else-if="wt === 'readonly'" class="text-body-large">{{ value ?? '-' }}</span>

  <v-text-field
    v-else
    :model-value="value ?? ''"
    :label="label"
    :type="inputType"
    variant="outlined"
    density="comfortable"
    clearable
    hide-details
    :disabled="disabled"
    @update:model-value="(v: any) => emit('update:value', v)"
  />

  <div v-if="wt === 'json' && jsonError" class="text-body-small text-error mt-1">{{ jsonError }}</div>

  <!-- Markdown / 富文本预览（D-03）：渲染前经 XSS 清理（J-04） -->
  <v-dialog v-if="wt === 'markdown' || wt === 'html'" v-model="previewVisible" max-width="760" scrollable>
    <v-card>
      <v-card-title>{{ label }} · {{ t('预览') }}</v-card-title>
      <v-card-text>
        <!-- eslint-disable-next-line vue/no-v-html -->
        <div class="field-preview" v-html="previewHtml" />
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="previewVisible = false">{{ t('关闭') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { marked } from 'marked';
import type { AreaOption, DataField, TimeSpanParts, TimeSpanUnit } from '@newlifex/cube';
import {
  createAreaCascade,
  joinTimeSpan,
  resolveWidget,
  splitTimeSpan,
  timeSpanUnitOfDescription,
} from '@newlifex/cube';
import cubeApi from '@/api';
import CronEditor from '@/components/CronEditor.vue';
import MapSelect from '@/components/MapSelect.vue';
import UserSearchSelect from '@/components/UserSearchSelect.vue';
import { isExplicitUserValueClear, mappedUserClearMessage } from '@/utils/form';
import { iconOptions, resolveIconName } from '@/utils/icons';
import { isMappedUserField, isUserField } from '@/utils/search';
import { readMapProvider } from '@/utils/searchControl';
import { isReadonlyUserField, resolveUserDisplay } from '@/utils/userSearch';
import { createLovLoader, optionsFromDataSource, type LovOption } from '@/utils/lov';
import { sanitizeHtml, sanitizeMarkdownHtml } from '@/utils/sanitize';
import { toast } from '@/utils/toast';
import { t } from '@/i18n';

const props = defineProps<{
  field: DataField;
  value?: any;
  disabled?: boolean;
  /** 实体路径（上传接口 = {typePath}/attachments）；为空时仅允许手填地址 */
  uploadType?: string;
  /** 主记录主键，编辑场景关联附件 */
  recordId?: number | string;
  /** 级联父字段的当前值（枚举子字典过滤） */
  parentValue?: unknown;
  /** 初始值（用于区分初始空值与用户清空） */
  initialValue?: unknown;
  /** 映射字段的既有显示名，优先用于回显 */
  initialLabel?: string;
}>();

const emit = defineEmits<{
  (e: 'update:value', v: any): void;
}>();

const mapping = computed(() => resolveWidget(props.field));
const wt = computed(() => mapping.value.widget);
const label = computed(() => props.field.displayName || props.field.name);

/** 大基数用户字段（itemType=user，含 Map 虚拟关联）：远程模糊选择，提交用户编号 */
const isUserWidget = computed(() => isUserField(props.field));
/** Cron 表达式字段（itemType=cron）：六段编辑器，不用纯文本框 */
const isCronWidget = computed(() => (props.field.itemType ?? '').trim().toLowerCase() === 'cron');
/** 其它关联表映射（mapProvider，非用户）：远程模糊选择，提交关联键 */
const isMapSelectWidget = computed(
  () => !isUserWidget.value && !isCronWidget.value && !!readMapProvider(props.field),
);
/** 只读用户字段不渲染可编辑选择器；Map 映射字段按关联键编辑，显示属性 readOnly 不阻止 */
const isUserReadonly = computed(() => isReadonlyUserField(props.field, !!props.disabled));
/** 映射用户字段被实际清空：仅用户操作触发，初始 null 未触碰不报错 */
const isMappedUserClearBlocked = computed(
  () =>
    isMappedUserField(props.field) &&
    isExplicitUserValueClear(props.field, props.value, props.initialValue),
);
const mappedUserClearError = computed(() => mappedUserClearMessage(props.field));
// 只读字段的既有映射名必须对应当前初始 ID，ID 变化后不能继续显示旧用户名称
const userDisplay = computed(() => resolveUserDisplay(props.value, props.initialValue, props.initialLabel));

const isSelect = computed(() => ['select', 'lov', 'lovMulti', 'mapSelect'].includes(wt.value));
const isMulti = computed(() => wt.value === 'lovMulti' || !!props.field.multiple || !!mapping.value.props?.multiple);
const isTextarea = computed(() => ['textarea', 'html', 'markdown', 'code', 'json'].includes(wt.value));

const nativeDateType = computed(() => {
  if (wt.value === 'datetime') return 'datetime-local';
  if (wt.value === 'time') return 'time';
  return 'date';
});

const inputType = computed(() => {
  switch (wt.value) {
    case 'email':
      return 'email';
    case 'phone':
      return 'tel';
    case 'url':
      return 'url';
    default:
      return 'text';
  }
});

const precisionOf = computed(() => Number(mapping.value.props?.precision ?? props.field.scale ?? 0) || 0);

// ── 下拉选项（本地字典优先，LOV 动态加载） ──
const lovLoader = createLovLoader(cubeApi.client);
const remoteOptions = ref<LovOption[]>([]);
const lovLoading = ref(false);

const localOptions = computed<LovOption[]>(() => {
  const ds = (mapping.value.props?.dataSource ?? props.field.dataSource) as Record<string, string> | undefined;
  return optionsFromDataSource(ds);
});

const rawOptions = computed(() => (localOptions.value.length ? localOptions.value : remoteOptions.value));

const filteredOptions = computed(() => {
  const parent = props.parentValue;
  if (parent === undefined || parent === null || parent === '') return rawOptions.value;
  const key = String(parent);
  const hasParent = rawOptions.value.some((item) => item.parent !== undefined && item.parent !== null);
  if (!hasParent) return rawOptions.value;
  return rawOptions.value.filter((item) => item.parent === null || item.parent === undefined || item.parent === key);
});

async function loadLov() {
  if (!isSelect.value || localOptions.value.length) return;
  const code = props.field.lovCode;
  if (!code) return;
  lovLoading.value = true;
  try {
    remoteOptions.value = await lovLoader.load(props.field);
  } finally {
    lovLoading.value = false;
  }
}

function toMultiArray(v: any): string[] {
  if (v == null || v === '') return [];
  if (Array.isArray(v)) return v.map(String);
  const text = String(v).trim();
  if (!text) return [];
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {
    /* 非 JSON，按逗号串处理 */
  }
  return text.split(',').map((item) => item.trim()).filter(Boolean);
}

const selectValue = computed(() => (isMulti.value ? toMultiArray(props.value) : (props.value ?? null)));

function normalizeSelectOut(v: any): any {
  if (!isMulti.value) return v ?? '';
  const array = Array.isArray(v) ? v : toMultiArray(v);
  return array.join(',');
}

// ── 时长 ──
const spanUnit = computed<TimeSpanUnit>(
  () => (mapping.value.props?.unit as TimeSpanUnit) ?? timeSpanUnitOfDescription(props.field.description),
);
const spanParts = ref<TimeSpanParts>(splitTimeSpan(props.value, spanUnit.value));
watch(
  () => props.value,
  (v) => {
    spanParts.value = splitTimeSpan(v, spanUnit.value);
  },
);

const spanPartsList = computed(() => [
  { value: spanParts.value.hours, max: undefined, precision: 0, placeholder: t('时') },
  { value: spanParts.value.minutes, max: 59, precision: 0, placeholder: t('分') },
  { value: spanParts.value.seconds, max: 59, precision: spanUnit.value === 'milliseconds' ? 3 : 0, placeholder: t('秒') },
]);

const SPAN_KEYS: (keyof TimeSpanParts)[] = ['hours', 'minutes', 'seconds'];

function onSpanChange(index: number, v: any) {
  const next = { ...spanParts.value, [SPAN_KEYS[index]]: Number(v ?? 0) || 0 };
  spanParts.value = next;
  emit('update:value', joinTimeSpan(next, spanUnit.value));
}

// ── JSON ──
const jsonError = ref('');
watch(
  () => props.value,
  (v) => {
    if (wt.value !== 'json') return;
    const text = String(v ?? '').trim();
    if (!text) {
      jsonError.value = '';
      return;
    }
    try {
      JSON.parse(text);
      jsonError.value = '';
    } catch (ex) {
      jsonError.value = ex instanceof Error ? ex.message : t('JSON 格式不正确');
    }
  },
);

function parseJson(): unknown {
  const text = String(props.value ?? '').trim();
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function formatJson() {
  const parsed = parseJson();
  if (parsed !== undefined) emit('update:value', JSON.stringify(parsed, null, 2));
}

function compressJson() {
  const parsed = parseJson();
  if (parsed !== undefined) emit('update:value', JSON.stringify(parsed));
}

// ── Markdown / HTML 预览 ──
const previewVisible = ref(false);
const previewHtml = computed(() => {
  const text = String(props.value ?? '');
  if (wt.value === 'markdown') {
    try {
      return sanitizeMarkdownHtml(marked.parse(text, { async: false }) as string);
    } catch {
      return sanitizeHtml(text);
    }
  }
  return sanitizeHtml(text);
});

// ── 上传 ──
const fileInput = ref<HTMLInputElement | null>(null);
const uploading = ref(false);

function chooseFile() {
  fileInput.value?.click();
}

async function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (!props.uploadType) {
    toast.warning(t('当前字段不支持上传，请直接填写地址'));
    return;
  }
  uploading.value = true;
  try {
    const res = await cubeApi.page.uploadFile(props.uploadType, file, {
      id: props.recordId == null ? undefined : Number(props.recordId),
      title: props.field.displayName,
    });
    const path = (res.data as { filePath?: string } | null)?.filePath;
    if (path) {
      emit('update:value', path);
      toast.success(t('上传成功'));
    } else {
      toast.error(res.message || t('上传失败'));
    }
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : t('上传失败'));
  } finally {
    uploading.value = false;
  }
}

// ── 地区级联 ──
const areaOptions = ref<AreaOption[][]>([]);
const areaPath = ref<number[]>([]);
let areaCascade: ReturnType<typeof createAreaCascade> | null = null;

function applyArea(state: { options: AreaOption[][]; path: number[] }) {
  areaOptions.value = state.options;
  areaPath.value = state.path;
}

async function initArea(value: any) {
  areaCascade ??= createAreaCascade(cubeApi.area, Number(mapping.value.props?.areaLevel ?? 3) || 3);
  const n = Number(value ?? 0);
  applyArea(await areaCascade.init(Number.isFinite(n) ? n : 0));
}

async function onAreaChange(level: number, v: any) {
  if (!areaCascade) return;
  const state = await areaCascade.selectLevel(level, v === '' || v == null ? null : Number(v));
  applyArea(state);
  emit('update:value', state.value ?? '');
}

onMounted(() => {
  if (wt.value === 'area') void initArea(props.value);
  void loadLov();
});

watch(
  () => props.field.lovCode,
  () => {
    remoteOptions.value = [];
    void loadLov();
  },
);

watch(
  () => props.value,
  (v) => {
    if (wt.value !== 'area' || !areaCascade) return;
    const current = areaCascade.snapshot.value;
    if (Number(v ?? 0) !== Number(current ?? 0)) void initArea(v);
  },
);
</script>

<style scoped>
.field-timespan {
  display: flex;
  gap: 6px;
}

.field-timespan__part {
  max-width: 96px;
}

.field-area {
  width: 100%;
}

.field-upload {
  width: 100%;
}

.field-upload__preview {
  border-radius: 4px;
  border: 1px solid rgba(0, 0, 0, 0.24);
}

.field-color-dot {
  display: inline-block;
  width: 14px;
  height: 14px;
  margin-top: 12px;
  border-radius: 3px;
  border: 1px solid rgba(0, 0, 0, 0.24);
}

.field-icon {
  width: 100%;
}

.field-icon__grid {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  margin-top: 4px;
}

.hidden-input {
  display: none;
}

.field-preview {
  font-size: var(--cube-fs-body);
  line-height: 1.6;
  word-break: break-word;
}
.field-preview :deep(pre) {
  padding: var(--cube-sp-3);
  background: var(--cube-surface-variant, rgba(0, 0, 0, 0.04));
  border-radius: var(--cube-radius);
  overflow: auto;
}
.field-preview :deep(table) {
  border-collapse: collapse;
  width: 100%;
}
.field-preview :deep(th),
.field-preview :deep(td) {
  border: 1px solid var(--cube-outline-variant, rgba(0, 0, 0, 0.12));
  padding: 4px 8px;
  text-align: start;
}
.field-preview :deep(img) {
  max-width: 100%;
}
</style>
