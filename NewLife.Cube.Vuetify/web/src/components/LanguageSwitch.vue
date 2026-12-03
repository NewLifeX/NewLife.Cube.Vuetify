<template>
  <v-menu v-if="!locked && options.length" location="bottom end">
    <template #activator="{ props }">
      <v-btn v-bind="props" icon="mdi-translate" variant="text" class="language-switch" :title="currentLabel" />
    </template>
    <v-list density="compact">
      <v-list-item @click="onSelect('')">
        <v-list-item-title>跟随系统</v-list-item-title>
        <v-list-item-action v-if="!saved"><v-icon icon="mdi-check" size="small" /></v-list-item-action>
      </v-list-item>
      <v-list-item v-for="item in options" :key="item.name" @click="onSelect(item.name)">
        <v-list-item-title>{{ item.nativeName || item.englishName || item.name }}</v-list-item-title>
        <v-list-item-action v-if="saved === item.name"><v-icon icon="mdi-check" size="small" /></v-list-item-action>
      </v-list-item>
    </v-list>
  </v-menu>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useAppStore } from '@/stores/app';
import { loadLanguage, saveLanguage } from '@/utils/language';

const appStore = useAppStore();
const saved = ref(loadLanguage());

const language = computed(() => appStore.siteConfig?.language ?? null);
const locked = computed(() => !!language.value?.locked);
const options = computed(() => language.value?.options ?? []);

const currentLabel = computed(() => {
  const current = saved.value || language.value?.current || language.value?.default || '';
  const hit = options.value.find((item) => item.name === current);
  return hit?.nativeName || current || '语言';
});

function onSelect(value: string) {
  saveLanguage(value);
  saved.value = value;
  // 菜单、元数据与运行时消息均由服务端按请求语言返回，刷新以重新拉取
  window.location.reload();
}
</script>
