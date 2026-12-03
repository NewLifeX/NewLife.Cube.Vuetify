<template>
  <v-card v-if="fields.length" class="search-bar mb-4" variant="outlined">
    <v-card-text class="pb-2">
      <v-form @submit.prevent="emit('search')">
        <v-row dense>
          <v-col v-for="field in fields" :key="field.name" cols="12" sm="6" md="3">
            <!-- 关键字 -->
            <v-text-field
              v-if="isKeywordField(field)"
              :model-value="textValue(field.name)"
              label="关键字"
              placeholder="请输入关键字"
              prepend-inner-icon="mdi-magnify"
              variant="outlined"
              density="comfortable"
              clearable
              hide-details
              @update:model-value="(v: any) => setValue(field.name, v)"
              @keydown.enter.prevent="emit('search')"
            />

            <!-- 日期区间 -->
            <div v-else-if="isRangeField(field) && isDateField(field)" class="range-row">
              <v-text-field
                :model-value="textValue(field.name)"
                type="date"
                variant="outlined"
                density="compact"
                hide-details
                @update:model-value="(v: any) => setValue(field.name, v)"
              />
              <span class="range-sep">至</span>
              <v-text-field
                :model-value="textValue(field.end)"
                type="date"
                variant="outlined"
                density="compact"
                hide-details
                @update:model-value="(v: any) => setValue(field.end, v)"
              />
            </div>

            <!-- 数值/文本区间 -->
            <div v-else-if="isRangeField(field)" class="range-row">
              <v-text-field
                :model-value="textValue(field.name)"
                placeholder="开始"
                variant="outlined"
                density="compact"
                hide-details
                @update:model-value="(v: any) => setValue(field.name, v)"
              />
              <span class="range-sep">至</span>
              <v-text-field
                :model-value="textValue(field.end)"
                placeholder="结束"
                variant="outlined"
                density="compact"
                hide-details
                @update:model-value="(v: any) => setValue(field.end, v)"
              />
            </div>

            <!-- 枚举 / 布尔 -->
            <v-select
              v-else-if="hasOptions(field)"
              :model-value="model[field.name] as any"
              :items="optionsOf(field)"
              item-title="label"
              item-value="value"
              :label="field.displayName || field.name"
              :placeholder="searchPlaceholder(field)"
              variant="outlined"
              density="comfortable"
              clearable
              hide-details
              @update:model-value="(v: any) => setValue(field.name, v)"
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
          <v-col cols="12" md="auto" class="d-flex align-center ga-2">
            <v-btn type="submit" color="primary" prepend-icon="mdi-magnify" :loading="loading">搜索</v-btn>
            <v-btn variant="outlined" @click="emit('reset')">重置</v-btn>
          </v-col>
        </v-row>
      </v-form>
    </v-card-text>
  </v-card>
</template>

<script setup lang="ts">
import type { DataField } from '@newlifex/cube';
import { isKeywordField, isRangeField, searchPlaceholder } from '@/utils/search';

defineProps<{
  fields: DataField[];
  loading?: boolean;
}>();

const model = defineModel<Record<string, unknown>>({ required: true });

const emit = defineEmits<{
  (e: 'search'): void;
  (e: 'reset'): void;
}>();

function textValue(key: string): string {
  const value = model.value[key];
  return value === null || value === undefined ? '' : String(value);
}

function setValue(key: string, value: unknown) {
  model.value[key] = value;
}

function isDateField(field: DataField): boolean {
  const type = (field.typeName ?? '').toLowerCase();
  return type === 'datetime' || type === 'date' || type === 'datetimeoffset';
}

function hasOptions(field: DataField): boolean {
  return (field.dataSource && Object.keys(field.dataSource).length > 0) || field.typeName === 'Boolean';
}

function optionsOf(field: DataField): Array<{ value: unknown; label: string }> {
  if (field.typeName === 'Boolean' && (!field.dataSource || !Object.keys(field.dataSource).length)) {
    return [
      { value: true, label: '是' },
      { value: false, label: '否' },
    ];
  }
  return Object.entries(field.dataSource ?? {}).map(([value, label]) => ({ value, label: String(label) }));
}
</script>

<style scoped>
.range-row {
  display: flex;
  align-items: center;
  gap: 4px;
}
.range-sep {
  color: rgba(var(--v-theme-on-surface), 0.6);
  font-size: 12px;
}
</style>
