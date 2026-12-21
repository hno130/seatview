<script setup>
import { computed } from 'vue';
import { formatClearance, formatDistance, formatWon, gradeLabel } from '@/utils/format';

const props = defineProps({
  /** 백엔드 SeatRecommendation: { rank, label, seatIds, totalPrice, reason, seats[] } */
  recommendation: { type: Object, required: true },
  canCompare: { type: Boolean, default: false },
});
const emit = defineEmits(['view', 'compare']);

const first = computed(() => props.recommendation.seats[0]);
const count = computed(() => props.recommendation.seats.length);
const priceText = computed(() =>
  count.value === 1
    ? `${gradeLabel(first.value.gradeName)} ${formatWon(props.recommendation.totalPrice)}`
    : `${count.value}석 ${formatWon(props.recommendation.totalPrice)}`,
);
const metricText = computed(() => {
  const distance = `무대까지 ${formatDistance(first.value.distanceM)}`;
  // 맨 앞줄처럼 앞사람이 없으면 여유 값이 없다.
  return first.value.clearanceCm == null
    ? distance
    : `${distance} · 앞사람 머리 위 여유 ${formatClearance(first.value.clearanceCm)}`;
});
</script>

<template>
  <div class="rec">
    <span class="head">
      <span class="label">{{ recommendation.rank }}. {{ recommendation.label }}</span>
      <span class="price">{{ priceText }}</span>
    </span>
    <span>{{ metricText }}</span>
    <span v-if="recommendation.reason">{{ recommendation.reason }}</span>
    <span class="actions">
      <button type="button" class="action action--main" @click="emit('view')">시야 보기</button>
      <button v-if="canCompare && count === 1" type="button" class="action" @click="emit('compare')">비교에 추가</button>
    </span>
  </div>
</template>

<style scoped>
.rec {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px;
  background: var(--color-card);
  border: 1px solid var(--color-border-nav);
  border-radius: var(--radius-card-sm);
  font-size: 14px;
}
.head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}
.label { font-weight: 700; }
.price { color: var(--color-text-sub); font-size: 13px; white-space: nowrap; }
.actions {
  display: flex;
  gap: 8px;
  margin-top: 4px;
}
.action {
  flex: 1 1 0;
  min-height: 44px;
  border-radius: var(--radius-input);
  background: var(--color-card);
  border: 1px solid var(--color-border-strong);
  font-weight: 700;
  cursor: pointer;
}
.action--main {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: var(--color-on-primary);
}
</style>
