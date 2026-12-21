import { ref } from 'vue';
import { defineStore } from 'pinia';

let nextId = 1;

export const useToastStore = defineStore('toast', () => {
  const toasts = ref([]);

  function dismiss(id) {
    toasts.value = toasts.value.filter((t) => t.id !== id);
  }

  /** @param action { label, handler } 가 있으면 버튼을 보여 주고 스스로 사라지지 않는다. */
  function show(message, { action = null, duration = 4000 } = {}) {
    const id = nextId;
    nextId += 1;
    toasts.value.push({ id, message, action });
    if (!action) setTimeout(() => dismiss(id), duration);
    return id;
  }

  return { toasts, show, dismiss };
});
