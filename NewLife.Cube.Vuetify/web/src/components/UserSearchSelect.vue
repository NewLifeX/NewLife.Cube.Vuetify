<script setup lang="ts">
/**
 * 远程用户模糊选择
 *
 * 用于日志等大基数关联字段（后端 `itemType=user`）：输入用户名/昵称/手机号，
 * 调 `/Cube/UserSearch` 取前 20 条建议，提交用户编号。
 *
 * 请求失败时保留已选用户回显并明确提示，可点击重试；不把失败伪装成“暂无数据”。
 * 新输入会立即作废在途请求并清空旧建议，避免慢请求返回后覆盖较新的搜索结果。
 * `/Cube/UserSearch` 只返回首屏匹配且通常仅启用用户；超出首屏或停用用户没有按 ID 查询的 API，
 * 无既有映射名时只能显示 `#编号` 占位，不伪造名称。
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import cubeApi from '@/api';
import { t } from '@/i18n';
import {
  createUserSearchLoader,
  toUserId,
  type UserSearchOption,
} from '@/utils/userSearch';

const props = withDefaults(
  defineProps<{
    modelValue?: number | string | null;
    /** 初始值；仅当当前值仍等于初始值时使用 initialLabel 回显 */
    initialValue?: unknown;
    /** 映射字段的既有显示名，优先于编号回显 */
    initialLabel?: string;
    placeholder?: string;
    disabled?: boolean;
  }>(),
  { modelValue: undefined, initialValue: undefined, initialLabel: '', placeholder: '', disabled: false },
);

const emit = defineEmits<{
  'update:modelValue': [value: number | undefined];
}>();

const options = ref<UserSearchOption[]>([]);
const loading = ref(false);
const error = ref('');
/** 刚选中的项：Vuetify 可能在新值回传前触发 search，保留名称避免回显退化成编号 */
let pickedOption: UserSearchOption | null = null;

const loader = createUserSearchLoader({
  request: async (keyword) => {
    const res = await cubeApi.client.get('/Cube/UserSearch', { params: { key: keyword || undefined } });
    return res?.data;
  },
  selected: () => toUserId(props.modelValue),
  selectedLabel: () => {
    const current = toUserId(props.modelValue);
    if (!current) return undefined;
    if (pickedOption?.value === current) return pickedOption.label;
    if (current !== toUserId(props.initialValue)) return undefined;
    return (props.initialLabel ?? '').trim() || undefined;
  },
  update: (state) => {
    options.value = state.options;
    loading.value = state.loading;
    error.value = state.error;
  },
});

/** 当前值归一为数字编号 */
function currentValue(): number | undefined {
  return toUserId(props.modelValue);
}

function onSearch(keyword: string | undefined): void {
  loader.search(keyword ?? '');
}

function onChange(value: unknown): void {
  const id = toUserId(value);
  // 选中事件可能先于 search 事件：先记住选项名称，供新值回传后的回显使用
  pickedOption = id ? options.value.find((item) => item.value === id) ?? null : null;
  emit('update:modelValue', id);
}

function retry(): void {
  loader.retry();
}

watch(
  () => props.modelValue,
  () => loader.refresh(),
);

onMounted(() => {
  if (props.disabled) {
    loader.refresh();
    return;
  }
  void loader.load('');
});

onBeforeUnmount(() => loader.dispose());
</script>

<template>
  <div class="user-search">
    <v-autocomplete
      :model-value="currentValue()"
      :items="options"
      item-title="label"
      item-value="value"
      :loading="loading"
      :disabled="disabled"
      :error="!!error"
      :placeholder="placeholder || t('请输入用户名')"
      :no-filter="true"
      variant="outlined"
      density="comfortable"
      hide-details
      clearable
      @update:model-value="onChange"
      @update:search="onSearch"
    />
    <div v-if="error && !disabled" class="user-search-error" role="alert">
      <span class="user-search-error__text">{{ error }}</span>
      <v-btn size="x-small" variant="text" color="primary" :loading="loading" @click="retry">{{ t('重试') }}</v-btn>
    </div>
  </div>
</template>

<style scoped>
.user-search {
  width: 100%;
}

.user-search-error {
  display: flex;
  align-items: center;
  gap: var(--cube-sp-1);
  margin-top: 2px;
}

.user-search-error__text {
  color: var(--cube-error, currentColor);
  font-size: var(--cube-fs-caption);
}
</style>
