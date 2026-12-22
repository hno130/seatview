<script setup>
import { computed } from 'vue';
import { RouterLink } from 'vue-router';

const props = defineProps({
  /** primary | secondary | danger | a | b */
  variant: { type: String, default: 'primary' },
  /** lg(52px) | md(48px) | sm(44px) */
  size: { type: String, default: 'lg' },
  /** 라우터 이동이면 to를 준다 */
  to: { type: [String, Object], default: null },
  disabled: { type: Boolean, default: false },
  block: { type: Boolean, default: false },
});

const tag = computed(() => (props.to && !props.disabled ? RouterLink : 'button'));
const attrs = computed(() => (tag.value === 'button' ? { type: 'button', disabled: props.disabled } : { to: props.to }));
</script>

<template>
  <component :is="tag" v-bind="attrs" class="button" :class="[`button--${variant}`, `button--${size}`, { 'button--block': block }]">
    <slot />
  </component>
</template>

<style scoped>
.button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 28px;
  border: 1px solid transparent;
  border-radius: var(--radius-button);
  font-weight: 700;
  font-size: 16px;
  text-decoration: none;
  cursor: pointer;
}
.button--lg { min-height: 52px; }
.button--md { min-height: 48px; padding: 0 24px; font-size: 15px; }
.button--sm { min-height: 44px; padding: 0 18px; font-size: 15px; }
.button--block { display: flex; width: 100%; }

.button--primary { background: var(--color-primary); color: var(--color-on-primary); }
.button--secondary { background: var(--color-card); border-color: var(--color-border-strong); color: var(--color-text); }
.button--danger { background: var(--color-danger-button); border-color: var(--color-danger-button); color: var(--color-on-primary); }
.button--a { background: var(--color-a-button); color: #ffffff; }
.button--b { background: var(--color-b-button); color: #ffffff; }

.button:disabled {
  background: var(--color-disabled);
  border-color: var(--color-disabled);
  color: var(--color-on-disabled);
  cursor: not-allowed;
}
.button--primary:not(:disabled):hover,
.button--a:not(:disabled):hover {
  background: var(--color-primary-hover);
  color: var(--color-on-primary);
}
.button--secondary:not(:disabled):hover {
  background: var(--color-soft);
  color: var(--color-text);
  border-color: var(--color-accent);
}
.button--danger:not(:disabled):hover,
.button--b:not(:disabled):hover {
  color: var(--color-on-primary);
  border-color: currentColor;
}
</style>
