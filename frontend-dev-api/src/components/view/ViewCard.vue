<script setup>
import BaseButton from '@/components/common/BaseButton.vue';

defineProps({
  name: { type: String, required: true },
  priceText: { type: String, default: '' },
  /** a(주황) | b(파랑) | neutral(묶음) */
  tone: { type: String, default: 'a' },
  /** 두 자리 비교일 때의 A, B 표시 */
  letter: { type: String, default: null },
  /** B 자리에만: "자리 바꾸기"와 닫기 */
  canSwap: { type: Boolean, default: false },
  /** 예매 버튼 글자. 없으면 버튼을 숨긴다(묶음). */
  bookLabel: { type: String, default: null },
  bookVariant: { type: String, default: 'primary' },
  bookDisabled: { type: Boolean, default: false },
  wide: { type: Boolean, default: false },
});
const emit = defineEmits(['swap', 'close', 'book']);
</script>

<template>
  <section class="card" :class="[`card--${tone}`, { 'card--wide': wide }]">
    <div class="head">
      <span class="name">
        <span v-if="letter" class="letter">{{ letter }}</span>
        {{ name }}
      </span>
      <span class="tools">
        <span class="price">{{ priceText }}</span>
        <template v-if="canSwap">
          <button type="button" class="tool" @click="emit('swap')">자리 바꾸기</button>
          <button type="button" class="tool tool--icon" aria-label="비교 끝내고 한 자리만 보기" @click="emit('close')">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
          </button>
        </template>
      </span>
    </div>
    <slot />
    <BaseButton v-if="bookLabel" block :variant="bookVariant" :disabled="bookDisabled" @click="emit('book')">{{ bookLabel }}</BaseButton>
  </section>
</template>

<style scoped>
.card {
  flex: 1 1 420px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  background: var(--color-card);
  border: 2px solid var(--color-a);
  border-radius: var(--radius-card);
}
.card--wide { flex: 3 1 520px; }
.card--b { border-color: var(--color-b); }
.card--neutral { border-color: var(--color-border-nav); }
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  min-height: 44px;
}
.name {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-weight: 700;
  font-size: 16px;
}
.letter {
  width: 24px;
  height: 24px;
  border-radius: var(--radius-pill);
  background: var(--color-a);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
}
.card--b .letter { background: var(--color-b); }
.tools {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.price { color: var(--color-text-sub); font-size: 14px; }
.tool {
  min-height: 44px;
  padding: 0 12px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  background: var(--color-card);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-input);
}
.tool--icon {
  width: 44px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
</style>
