<template>
  <v-container class="fill-height justify-center status-page">
    <v-card class="cube-card status-card" max-width="620" width="100%">
      <v-card-text class="text-center">
        <v-icon icon="mdi-map-search-outline" size="56" color="info" class="mb-2" />
        <div class="cube-page-title">{{ t('页面不存在') }}</div>
        <div class="cube-caption mt-2">{{ t('请检查地址是否正确，或返回首页继续操作') }}</div>

        <v-text-field
          v-model="keyword"
          class="mt-4"
          :label="t('搜索菜单')"
          :placeholder="t('输入菜单名称，回车跳转')"
          prepend-inner-icon="mdi-magnify"
          variant="outlined"
          density="comfortable"
          hide-details
          @keydown.enter.prevent="goFirst"
        />
        <v-list v-if="results.length" density="compact" class="text-start mt-2">
          <v-list-item
            v-for="item in results"
            :key="item.menu.id"
            :title="item.menu.displayName || item.menu.name"
            :subtitle="item.menu.url"
            @click="go(item.menu.url!)"
          />
        </v-list>

        <div class="d-flex justify-center ga-2 mt-5 flex-wrap">
          <v-btn color="primary" prepend-icon="mdi-home" @click="router.push('/home')">{{ t('返回首页') }}</v-btn>
          <v-btn variant="outlined" prepend-icon="mdi-arrow-left" @click="goBack">{{ t('返回上一页') }}</v-btn>
        </div>
      </v-card-text>
    </v-card>
  </v-container>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useUserStore } from '@/stores/user';
import { searchMenus } from '@/utils/menu';
import { t } from '@/i18n';

const router = useRouter();
const userStore = useUserStore();
const keyword = ref('');

const results = computed(() => (keyword.value.trim() ? searchMenus(userStore.menus ?? [], keyword.value, 6) : []));

function go(url: string) {
  void router.push(url);
}

function goFirst() {
  const first = results.value[0];
  if (first?.menu.url) go(first.menu.url);
}

function goBack() {
  if (window.history.length > 1) router.back();
  else void router.push('/home');
}
</script>

<style scoped>
.status-card {
  padding: var(--cube-sp-5);
}
</style>
