<script setup>
defineProps({ current: { type: Number, required: true } });

// TODO(문구 확인): 예매 흐름이 바뀐 뒤에도 4단계 이름은 목업의 "예매 확인" 그대로 둔다.
const steps = ['공연 선택', '좌석 고르기', '시야 보기', '예매 확인', '완료'];
</script>

<template>
  <ol class="steps" aria-label="예매 단계">
    <li v-for="(label, index) in steps" :key="label" :class="{ 'is-current': index + 1 === current }" :aria-current="index + 1 === current ? 'step' : undefined">
      {{ index + 1 }} {{ label }}
    </li>
  </ol>
</template>

<style scoped>
.steps {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;
  list-style: none;
  margin: 0;
  padding: 14px max(var(--gutter), calc((100% - var(--content-width)) / 2 + var(--gutter)));
  background: var(--color-card);
  border-bottom: 1px solid var(--color-border);
  font-size: 13px;
  font-weight: 500;
  color: var(--color-text-sub);
}
.is-current {
  color: var(--color-accent);
  font-weight: 700;
}
@media (max-width: 640px) {
  .steps { padding: 12px 20px; }
}
</style>
