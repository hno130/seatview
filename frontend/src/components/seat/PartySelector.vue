<script setup>
const party = defineModel({ type: Number, required: true });
const options = [1, 2, 3, 4];
</script>

<template>
  <div class="party" role="group" aria-label="인원 수">
    <span class="party-title">인원</span>
    <button
      v-for="n in options"
      :key="n"
      type="button"
      class="party-option"
      :class="{ 'is-on': n === party }"
      :aria-pressed="n === party"
      :aria-label="`인원 ${n}명`"
      @click="party = n"
    >
      {{ n }}
    </button>
    <span class="party-unit">명</span>
  </div>
</template>

<style scoped>
.party {
  display: flex;
  align-items: center;
  gap: 8px;
}
.party-title { font-weight: 700; margin-right: 4px; }
.party-unit { margin-left: 4px; font-size: 13px; color: var(--color-text-sub); }
.party-option {
  width: 44px;
  height: 44px;
  padding: 0;
  font-weight: 700;
  cursor: pointer;
  border-radius: var(--radius-pill);
  background: var(--color-card);
  color: var(--color-text);
  border: 1px solid var(--color-border-strong);
}
.party-option.is-on {
  background: var(--color-primary);
  color: var(--color-on-primary);
  border-color: var(--color-primary);
}
</style>
