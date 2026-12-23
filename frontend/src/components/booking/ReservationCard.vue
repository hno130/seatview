<script setup>
import { computed } from 'vue';
import { formatSchedule, formatWon, gradeLabel, seatName } from '@/utils/format';

const props = defineProps({ reservation: { type: Object, required: true } });
const emit = defineEmits(['cancel']);

// TODO(문구 확인): 목업에는 "예매 완료"와 "취소됨"만 있다. 결제 대기와 시간 만료는 백엔드 상태에 맞춰 새로 붙인 말이다.
const STATUS = {
  CONFIRMED: { label: '예매 완료', off: false },
  PENDING: { label: '결제 대기', off: false },
  EXPIRED: { label: '시간 만료', off: true },
  CANCELLED: { label: '취소됨', off: true },
};
const state = computed(() => STATUS[props.reservation.status] ?? STATUS.CANCELLED);
const pending = computed(() => props.reservation.status === 'PENDING');
const seatLines = computed(() =>
  props.reservation.seats.map((seat) => `${seatName(seat.seatCode)} · ${gradeLabel(seat.gradeName)} ${formatWon(seat.price)}`),
);
</script>

<template>
  <article class="ticket">
    <RouterLink class="info" :to="{ name: 'reservation-detail', params: { reservationId: reservation.reservationId } }">
      <span class="status" :class="{ 'status--off': state.off, 'status--wait': pending }">{{ state.label }}</span>
      <span class="title">{{ reservation.performanceTitle }}</span>
      <span class="when">{{ formatSchedule(reservation.startAt) }} · {{ reservation.venueName }}</span>
      <span v-for="line in seatLines" :key="line" class="seat">{{ line }}</span>
      <span v-if="reservation.seats.length > 1" class="seat">합계 {{ formatWon(reservation.totalPrice) }}</span>
      <span class="open">예매 정보 · 좌석 시야 보기 <span aria-hidden="true">→</span></span>
    </RouterLink>
    <div v-if="!state.off" class="actions">
      <RouterLink v-if="pending" class="pay" :to="{ name: 'payment', params: { reservationId: reservation.reservationId } }">결제하기</RouterLink>
      <button type="button" class="cancel" @click="emit('cancel', reservation)">예매 취소</button>
    </div>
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
  flex: 1 1 260px;
  color: inherit;
  text-decoration: none;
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
.status--wait {
  background: var(--color-warn-bg);
  color: var(--color-warn-text);
}
.title { font-weight: 700; font-size: 17px; }
.when { color: var(--color-text-sub); font-size: 14px; }
.seat { font-size: 14px; }
.actions {
  display: flex;
  gap: 8px;
}
.pay {
  min-height: 44px;
  padding: 0 18px;
  display: inline-flex;
  align-items: center;
  font-weight: 700;
  text-decoration: none;
  border-radius: var(--radius-button);
  background: var(--color-primary);
  color: var(--color-on-primary);
}
.cancel {
  min-height: 44px;
  padding: 0 18px;
  font-weight: 700;
  cursor: pointer;
  border-radius: var(--radius-button);
  background: var(--color-card);
  border: 1px solid var(--color-border-strong);
}
.info:hover .title { text-decoration: underline; }
.open { margin-top: 6px; font-size: 13px; font-weight: 700; color: var(--color-accent); }
</style>
