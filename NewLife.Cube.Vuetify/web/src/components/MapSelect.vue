<template>
  <!-- 关联表远程模糊选择（SPA-20r）：输入关键字检索前 20 条，提交关联键 -->
  <div
    class="field-map-select"
    :data-map-select="field.name"
    :data-map-provider="provider?.entity || provider?.table || ''"
  >
    <v-autocomplete
      :model-value="(value as any)"
      :items="options"
      item-title="label"
      item-value="value"
      :label="label"
      :placeholder="placeholder"
      :loading="loading"
      :disabled="disabled"
      :error-messages="error ? [error] : []"
      :clearable="clearable"
      variant="outlined"
      density="comfortable"
      hide-details="auto"
      no-filter
      auto-select-first
      class="field-map-select__input"
      @update:search="(text: string) => loader.search(text)"
      @update:model-value="onChange"
    >
      <template v-if="error" #append-item>
        <v-list-item :title="t('重试')" @click="loader.retry()" />
      </template>
    </v-autocomplete>
  </div>
</template>
<script setup lang="ts">
/**
 * 关联表远程模糊选择（对齐 SPA-20r / 基准 MapSelect.vue）。
 *
 * 字段带 `mapProvider` 且后端未下发 `dataSource`（关联表太大）时使用：
 * - 用户实体：`/Cube/UserSearch?key=`；
 * - 其它实体：`/api/{entity}?q=`，取前 20 条，显示 `mapProvider.display`，提交关联键。
 *
 * 已选项即使不在当前结果里也保留名称或编号占位；请求失败明确提示并可重试，
 * 不把失败伪装成"暂无数据"。
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import cubeApi from '@/api';
import { t } from '@/i18n';
import { createMapSearchLoader, mapSearchContext, type MapSearchOption } from '@/utils/mapSearch';
import type { DataField } from '@newlifex/cube';

const props = withDefaults(
  defineProps<{
    field: DataField;
    value?: unknown;
    /** 当前值可用的既有显示名（来自列表行） */
    initialLabel?: string;
    label?: string;
    placeholder?: string;
    disabled?: boolean;
    clearable?: boolean;
  }>(),
  { value: undefined, initialLabel: '', label: '', placeholder: '', disabled: false, clearable: true },
);

const emit = defineEmits<{
  (e: 'update:value', v: number | string | undefined): void;
}>();

const { provider, keyName } = mapSearchContext(props.field);
const options = ref<MapSearchOption[]>([]);
const loading = ref(false);
const error = ref('');
let pickedLabel = '';

const loader = createMapSearchLoader({
  provider,
  keyName,
  request: (config) => cubeApi.client.get(config.url, { params: config.params }).then((res) => res?.data),
  selected: () => props.value,
  selectedLabel: () => pickedLabel || props.initialLabel,
  update: (state) => {
    options.value = state.options;
    loading.value = state.loading;
    error.value = state.error;
  },
});

function onChange(value: unknown): void {
  const hit = options.value.find((item) => String(item.value) === String(value));
  pickedLabel = hit?.label ?? '';
  if (value === undefined || value === null || value === '') {
    emit('update:value', undefined);
    return;
  }
  const numeric = Number(value);
  emit('update:value', Number.isFinite(numeric) && String(value).trim() !== '' ? numeric : (value as string));
}

onMounted(() => {
  pickedLabel = props.initialLabel;
  void loader.load('');
});

watch(
  () => provider?.entity,
  () => {
    options.value = [];
    void loader.load('');
  },
);

onBeforeUnmount(() => loader.dispose());
</script>

<style scoped>
.field-map-select {
  width: 100%;
}
</style>
