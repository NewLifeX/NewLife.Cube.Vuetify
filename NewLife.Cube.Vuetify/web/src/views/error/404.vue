<template>
  <v-container class="fill-height justify-center">
    <v-empty-state icon="mdi-map-search-outline" title="页面不存在" text="访问的地址不存在或已被移除。">
      <template #actions>
        <v-btn color="primary" @click="router.push('/home')">返回首页</v-btn>
      </template>
    </v-empty-state>
  </v-container>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router';

const router = useRouter();
</script>
