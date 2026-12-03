<template>
  <v-container class="fill-height justify-center">
    <v-empty-state icon="mdi-lock-alert" title="没有访问权限" text="当前账号无权访问该页面，请联系管理员开通权限。">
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
