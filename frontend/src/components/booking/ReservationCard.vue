<script setup>
import { computed } from 'vue';
import { formatSchedule, formatWon, gradeLabel, seatName } from '@/utils/format';

const props = defineProps({ reservation: { type: Object, required: true } });
const emit = defineEmits(['cancel']);

const cancelled = computed(() => props.reservation.status === 'CANCELLED');
const seatLines = computed(() =>
  props.reservation.seats.map((seat) => `${seatName(seat.seatCode)} · ${gradeLabel(seat.gradeName)} ${formatWon(seat.price)}`),
);
</script>

<template>
  <article class="ticket">
    <div class="info">
      <span class="status" :class="{ 'status--off': cancelled }">{{ cancelled ? '취소됨' : '예매 완료' }}</span>
      <span class="title">{{ reservation.performanceTitle }}</span>
      <span class="when">{{ formatSchedule(reservation.startAt) }} · {{ reservation.venueName }}</span>
      <span v-for="line in seatLines" :key="line" class="seat">{{ line }}</span>
      <span v-if="reservation.seats.length > 1" class="seat">합계 {{ formatWon(reservation.totalPrice) }}</span>
    </div>
    <button v-if="!cancelled" type="button" class="cancel" @click="emit('cancel', reservation)">예매 취소</button>
  </article>
</template>

<style scoped>
.ticket {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  align-items: center;
  justify-content: space-between;
  padding: 20px 22px;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
}
.info {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.status {
  align-self: flex-start;
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  font-size: 12px;
  font-weight: 700;
  background: var(--color-success-bg);
  color: var(--color-success-text);
}
.status--off {
  background: var(--color-pill-gray-bg);
  color: var(--color-text-sub);
}
.title { font-weight: 700; font-size: 17px; }
.when { color: var(--color-text-sub); font-size: 14px; }
.seat { font-size: 14px; }
.cancel {
  min-height: 44px;
  padding: 0 18px;
  font-weight: 700;
  cursor: pointer;
  border-radius: var(--radius-button);
  background: var(--color-card);
  border: 1px solid var(--color-border-strong);
}
</style>
