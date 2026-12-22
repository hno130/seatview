<script setup>
import { computed } from 'vue';
import { formatWon, gradeLabel, seatName } from '@/utils/format';
import MascotPortrait from '@/components/common/MascotPortrait.vue';

const props = defineProps({
  /** 좌석 상태 API의 좌석 객체들 (고른 순서대로) */
  seats: { type: Array, required: true },
});

const total = computed(() => props.seats.reduce((sum, seat) => sum + seat.price, 0));
</script>

<template>
  <div class="card" :class="{ 'has-pick': seats.length }">
    <div v-if="!seats.length" class="empty">
      <MascotPortrait character="seat" />
      <span>배치도에서 자리를 눌러 주세요</span>
    </div>
    <div v-for="seat in seats" :key="seat.seatCode" class="row">
      <span class="name">{{ seatName(seat.seatCode) }}</span>
      <span class="price">{{ gradeLabel(seat.gradeName) }} {{ formatWon(seat.price) }}</span>
    </div>
    <div v-if="seats.length" class="total">
      <span>합계</span>
      <strong>{{ formatWon(total) }}</strong>
    </div>
  </div>
</template>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  background: var(--color-card);
  border: 2px solid var(--color-border);
  border-radius: var(--radius-card-sm);
  overflow: hidden;
}
.card.has-pick { border-color: var(--color-a); }
.empty {
  --mascot-size: 52px;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px 18px;
  color: var(--color-text-sub);
  font-size: 14px;
}
.row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  padding: 11px 18px;
  border-bottom: 1px solid var(--color-divider);
}
.name { font-weight: 700; font-size: 14px; }
.price { color: var(--color-text-sub); font-size: 13px; white-space: nowrap; }
.total {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 12px 18px;
  background: var(--color-soft);
  font-size: 14px;
  font-weight: 500;
}
.total strong { font-weight: 800; font-size: 17px; }
</style>
