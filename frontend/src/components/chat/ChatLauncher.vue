<script setup>
import { useChatStore } from '@/stores/chat';
import MascotPortrait from '@/components/common/MascotPortrait.vue';
import ChatPanel from './ChatPanel.vue';

const chat = useChatStore();
</script>

<template>
  <button v-if="!chat.open" type="button" class="launcher" @click="chat.open = true">
    <MascotPortrait character="view" />
    AI 좌석 추천
  </button>
  <ChatPanel v-else @close="chat.open = false" />
</template>

<style scoped>
.launcher {
  --mascot-size: 32px;
  position: fixed;
  right: 32px;
  bottom: 28px;
  z-index: 40;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 48px;
  padding: 0 16px 0 8px;
  border: 1px solid var(--color-border-nav);
  border-radius: var(--radius-pill);
  background: var(--color-card);
  color: var(--color-text);
  font-weight: 700;
  cursor: pointer;
  box-shadow: var(--shadow-float);
}
.launcher:hover {
  background: var(--color-soft);
  border-color: var(--color-accent);
}
@media (max-width: 640px) {
  .launcher { right: 16px; bottom: 16px; }
}
</style>
