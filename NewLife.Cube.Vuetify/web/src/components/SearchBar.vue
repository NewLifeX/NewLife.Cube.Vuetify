<template>
  <v-card v-if="fields.length" class="search-bar cube-card mb-4" variant="outlined">
    <v-card-text class="pb-2">
      <v-form @submit.prevent="emit('search')">
        <v-row density="compact">
          <v-col v-for="field in visibleFields" :key="field.name" cols="12" sm="6" md="3">
            <!-- 关联表远程模糊选择（SPA-20r）：提交关联键 -->
            <MapSelect
              v-if="controlOf(field) === 'map'"
              :field="field"
              :label="field.displayName || field.name"
              :value="model[field.name]"
              @update:value="(v: any) => setValue(field.name, v)"
            />

            <!-- 用户等大基数关联：远程模糊选择，提交用户编号 -->
            <UserSearchSelect
              v-else-if="controlOf(field) === 'user'"
              :model-value="model[field.name] as any"
              :placeholder="t('请输入用户名')"
              @update:model-value="(v: any) => setValue(field.name, v)"
            />

            <!-- 区间：日期 / 数值 / 文本 -->
            <div v-else-if="controlOf(field) === 'range'" class="range-row">
              <v-text-field
                :model-value="textValue(field.name)"
                :type="rangeInputType(field)"
                :placeholder="t('开始')"
                variant="outlined"
                density="compact"
                hide-details
                @update:model-value="(v: any) => setValue(field.name, v)"
              />
              <span class="range-sep">{{ t('至') }}</span>
              <v-text-field
                :model-value="textValue(field.end ?? '')"
                :type="rangeInputType(field)"
                :placeholder="t('结束')"
                variant="outlined"
                density="compact"
                hide-details
                @update:model-value="(v: any) => setValue(field.end ?? '', v)"
              />
            </div>

            <!-- 地区级联 / LOV：复用表单控件，避免搜索区重复实现状态机 -->
            <FieldInput
              v-else-if="usesFieldInput(field)"
              :field="field"
              :value="model[field.name]"
              @update:value="(v: any) => setValue(field.name, v)"
            />

            <!-- 布尔 / 枚举 / 数据源：单选或多选 -->
            <v-select
              v-else-if="controlOf(field) === 'select'"
              :model-value="model[field.name] as any"
              :items="optionsOf(field)"
              item-title="label"
              item-value="value"
              :multiple="isMultiple(field)"
              :chips="isMultiple(field)"
              :label="field.displayName || field.name"
              :placeholder="searchPlaceholder(field)"
              variant="outlined"
              density="comfortable"
              clearable
              hide-details
              @update:model-value="(v: any) => setValue(field.name, v ?? undefined)"
            />

            <!-- 其它文本 -->
            <v-text-field
              v-else
              :model-value="textValue(field.name)"
              :label="field.displayName || field.name"
              :placeholder="searchPlaceholder(field)"
              variant="outlined"
              density="comfortable"
              clearable
              hide-details
              @update:model-value="(v: any) => setValue(field.name, v)"
              @keydown.enter.prevent="emit('search')"
            />
          </v-col>

          <v-col cols="12" md="auto" class="d-flex align-center flex-wrap ga-2">
            <!-- 关键字是最后一个查询项：紧邻搜索按钮、无标签 -->
            <v-text-field
              v-if="keywordField"
              :model-value="textValue(keywordName)"
              :placeholder="t('请输入关键字')"
              prepend-inner-icon="mdi-magnify"
              variant="outlined"
              density="comfortable"
              clearable
              hide-details
              class="search-keyword"
              @update:model-value="(v: any) => setValue(keywordName, v)"
              @keydown.enter.prevent="emit('search')"
            />
            <v-btn type="submit" color="primary" prepend-icon="mdi-magnify" :loading="loading">{{ t('搜索') }}</v-btn>
            <v-btn variant="outlined" @click="emit('reset')">{{ t('重置') }}</v-btn>
            <v-btn
              v-if="collapsible"
              variant="text"
              :append-icon="expanded ? 'mdi-chevron-up' : 'mdi-chevron-down'"
              @click="expanded = !expanded"
            >
              {{ expanded ? t('收起') : t('展开') }}
            </v-btn>
          </v-col>
        </v-row>
      </v-form>
    </v-card-text>
  </v-card>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { DataField } from '@newlifex/cube';
import FieldInput from '@/components/FieldInput.vue';
import MapSelect from '@/components/MapSelect.vue';
import UserSearchSelect from '@/components/UserSearchSelect.vue';
import { isKeywordField, searchPlaceholder } from '@/utils/search';
import { resolveSearchControl, visibleSearchFields, type SearchControl } from '@/utils/searchControl';
import { t } from '@/i18n';

const props = defineProps<{
  fields: DataField[];
  loading?: boolean;
  /** 超过该数量时折叠，默认 4 个条件 */
  collapseAfter?: number;
}>();

const model = defineModel<Record<string, unknown>>({ required: true });

const emit = defineEmits<{
  (e: 'search'): void;
  (e: 'reset'): void;
}>();

/** 关键字查询项（kind=keyword）：最后一个查询项，紧邻搜索按钮且无标签 */
const keywordField = computed(() => props.fields.find((field) => isKeywordField(field)));
const keywordName = computed(() => keywordField.value?.name ?? 'q');

/**
 * 条件区字段：剔除关键字与"无数据源、无映射的数值列"。
 *
 * 外键列（`mapProvider`）绝不再落入数值区间分支——这正是 SPA-20r 要修的问题。
 */
const conditionFields = computed(() => visibleSearchFields(props.fields));

/** 未展开时展示的条件数（关键字不计入折叠） */
const expanded = ref(false);
const collapsible = computed(() => conditionFields.value.length > (props.collapseAfter ?? 4));
const visibleFields = computed(() => {
  if (!collapsible.value || expanded.value) return conditionFields.value;
  return conditionFields.value.slice(0, props.collapseAfter ?? 4);
});

/** 每个字段的控件形态只解析一次，模板里反复调用不重复计算 */
const controls = computed<Map<string, SearchControl>>(
  () => new Map(props.fields.map((field) => [field.name, resolveSearchControl(field)])),
);

function controlOf(field: DataField): SearchControl {
  return controls.value.get(field.name) ?? resolveSearchControl(field);
}

// 条件数量变化（切换实体）时收起
watch(
  () => props.fields,
  () => {
    expanded.value = false;
  },
);

function textValue(key: string): string {
  const value = model.value[key];
  return value === null || value === undefined ? '' : String(value);
}

function setValue(key: string, value: unknown) {
  if (!key) return;
  model.value[key] = value;
}

function isDateField(field: DataField): boolean {
  const type = (field.typeName ?? '').toLowerCase();
  return type === 'datetime' || type === 'date' || type === 'datetimeoffset';
}

function rangeInputType(field: DataField): string {
  return isDateField(field) ? 'date' : 'text';
}

function itemTypeOf(field: DataField): string {
  return (field.itemType ?? '').trim().toLowerCase();
}

/** 地区与 LOV 走 FieldInput（级联/远程选项逻辑复用） */
function usesFieldInput(field: DataField): boolean {
  const itemType = itemTypeOf(field);
  if (itemType === 'area' || /^area[1-4]$/.test(itemType)) return true;
  return !!field.lovCode;
}

function isMultiple(field: DataField): boolean {
  if (field.multiple) return true;
  const itemType = itemTypeOf(field);
  return itemType === 'multipleselect' || itemType === 'multiselect' || itemType === 'checkboxlist';
}

function optionsOf(field: DataField): Array<{ value: unknown; label: string }> {
  if (field.typeName === 'Boolean' && (!field.dataSource || !Object.keys(field.dataSource).length)) {
    return [
      { value: true, label: t('是') },
      { value: false, label: t('否') },
    ];
  }
  return Object.entries(field.dataSource ?? {}).map(([value, label]) => {
    const numeric = value.trim() !== '' && Number.isFinite(Number(value));
    return { value: numeric ? Number(value) : value, label: String(label) };
  });
}
</script>

<style scoped>
.range-row {
  display: flex;
  align-items: center;
  gap: var(--cube-sp-1);
}
.search-keyword {
  width: 220px;
  min-width: 160px;
}
.range-sep {
  color: var(--cube-on-surface-variant, rgba(0, 0, 0, 0.6));
  font-size: var(--cube-fs-caption);
}
</style>
