<script setup>
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue';

defineProps({
  title: { type: String, required: true },
  /** 창의 이름 (스크린 리더용) */
  label: { type: String, required: true },
  maxWidth: { type: Number, default: 420 },
});
const emit = defineEmits(['close']);

const dialog = useTemplateRef('dialog');
let previousFocus = null;

function onKeydown(event) {
  if (event.key === 'Escape') emit('close');
}

onMounted(() => {
  previousFocus = document.activeElement;
  dialog.value?.focus();
  document.addEventListener('keydown', onKeydown);
});
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown);
  previousFocus?.focus?.();
});
</script>

<template>
  <Teleport to="body">
    <div class="overlay" @click.self="emit('close')">
      <div ref="dialog" class="dialog" role="dialog" aria-modal="true" :aria-label="label" tabindex="-1" :style="{ maxWidth: `${maxWidth}px` }">
        <div class="dialog-head">
          <div class="dialog-title">
            <h2>{{ title }}</h2>
            <slot name="subtitle" />
          </div>
          <slot name="head-action" />
        </div>
        <slot />
        <div v-if="$slots.actions" class="dialog-actions">
          <slot name="actions" />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 56px 24px 24px;
  overflow-y: auto;
  background: var(--overlay);
}
.dialog {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 26px 26px 22px;
  background: var(--color-card);
  border-radius: var(--radius-popup);
}
.dialog-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.dialog-title {
  display: flex;
  flex-direction: column;
  font-size: 13px;
  color: var(--color-text-sub);
}
.dialog-title h2 {
  margin: 0;
  font-size: 19px;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: var(--color-text);
}
.dialog-actions {
  display: flex;
  gap: 10px;
}
.dialog-actions > :deep(*) {
  flex: 1 1 0;
}
</style>
