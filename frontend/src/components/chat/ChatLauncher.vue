<script setup>
import { useChatStore } from '@/stores/chat';
import ChatPanel from './ChatPanel.vue';

const chat = useChatStore();
</script>

<template>
  <button v-if="!chat.open" type="button" class="launcher" @click="chat.open = true">
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M3 4.5A1.5 1.5 0 014.5 3h11A1.5 1.5 0 0117 4.5v8a1.5 1.5 0 01-1.5 1.5H9l-4 3v-3h-.5A1.5 1.5 0 013 12.5v-8z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" /></svg>
    AI 좌석 추천
  </button>
  <ChatPanel v-else @close="chat.open = false" />
</template>

<style scoped>
.launcher {
  position: fixed;
  right: 32px;
  bottom: 28px;
  z-index: 40;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 48px;
  padding: 0 20px;
  border: 0;
  border-radius: var(--radius-pill);
  background: var(--color-ai);
  color: #ffffff;
  font-weight: 700;
  cursor: pointer;
  box-shadow: var(--shadow-float);
}
@media (max-width: 640px) {
  .launcher { right: 16px; bottom: 16px; }
}
</style>
