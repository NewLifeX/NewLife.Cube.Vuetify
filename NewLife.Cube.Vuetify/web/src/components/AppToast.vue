<template>
  <div class="app-toast" aria-live="polite">
    <TransitionGroup name="app-toast">
      <v-alert
        v-for="item in toastState.items"
        :key="item.id"
        :type="item.type"
        variant="elevated"
        density="compact"
        closable
        class="app-toast__item"
        @click:close="dismissToast(item.id)"
      >
        {{ item.text }}
      </v-alert>
    </TransitionGroup>
  </div>
</template>

<script setup lang="ts">
import { dismissToast, toastState } from '@/utils/toast';
</script>

<style scoped>
.app-toast {
  position: fixed;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 3000;
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: min(480px, calc(100vw - 32px));
  pointer-events: none;
}
.app-toast__item {
  pointer-events: auto;
}
.app-toast-enter-active,
.app-toast-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}
.app-toast-enter-from,
.app-toast-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}
</style>
