<script setup>
import { useToastStore } from '@/stores/toast';

const toast = useToastStore();

function run(item) {
  toast.dismiss(item.id);
  item.action.handler();
}
</script>

<template>
  <div class="toasts" role="status" aria-live="polite">
    <div v-for="item in toast.toasts" :key="item.id" class="toast">
      <span>{{ item.message }}</span>
      <button v-if="item.action" type="button" class="toast-action" @click="run(item)">{{ item.action.label }}</button>
      <button type="button" class="toast-close" aria-label="알림 닫기" @click="toast.dismiss(item.id)">×</button>
    </div>
  </div>
</template>

<style scoped>
.toasts {
  position: fixed;
  left: 50%;
  bottom: 28px;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  gap: 8px;
  z-index: 60;
  width: min(480px, calc(100vw - 32px));
}
.toast {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 6px 6px 6px 18px;
  min-height: 52px;
  border-radius: var(--radius-card-sm);
  background: var(--color-primary);
  color: var(--color-on-primary);
  font-size: 14px;
  box-shadow: var(--shadow-float);
}
.toast span { flex: 1 1 auto; }
.toast-action,
.toast-close {
  min-height: 40px;
  min-width: 40px;
  padding: 0 12px;
  border: 1px solid rgba(255, 255, 255, 0.5);
  border-radius: var(--radius-input);
  background: none;
  color: #ffffff;
  font-weight: 700;
  cursor: pointer;
}
.toast-close { border: 0; font-size: 18px; }
</style>
