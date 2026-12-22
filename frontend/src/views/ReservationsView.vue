<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { cancelReservation, fetchMyReservations } from '@/api/bookings';
import { useBookingStore } from '@/stores/booking';
import { useToastStore } from '@/stores/toast';
import { formatSchedule, seatName } from '@/utils/format';
import BaseButton from '@/components/common/BaseButton.vue';
import ConfirmDialog from '@/components/common/ConfirmDialog.vue';
import ReservationCard from '@/components/booking/ReservationCard.vue';

const route = useRoute();
const booking = useBookingStore();
const toast = useToastStore();

const reservations = ref([]);
const loading = ref(true);
const failed = ref(false);
const asking = ref(null);
const cancelling = ref(false);

// 방금 결제를 확정하고 넘어온 경우에만 완료 안내를 보여 준다.
const done = computed(() =>
  booking.completed && String(booking.completed.reservationId) === route.query.done ? booking.completed : null,
);
const doneSeats = computed(() => {
  if (!done.value) return '';
  const [first, ...rest] = done.value.seatCodes;
  return rest.length ? `${seatName(first)} 외 ${rest.length}석` : seatName(first);
});

async function load() {
  loading.value = true;
  failed.value = false;
  try {
    reservations.value = await fetchMyReservations();
  } catch (error) {
    if (error.status === 401) return;
    failed.value = true;
    toast.show(error.message, { action: { label: '다시 시도', handler: load } });
  } finally {
    loading.value = false;
  }
}

async function confirmCancel() {
  if (cancelling.value) return;
  cancelling.value = true;
  try {
    await cancelReservation(asking.value.reservationId);
    asking.value = null;
    await load();
  } catch (error) {
    asking.value = null;
    if (error.status !== 401) toast.show(error.message);
  } finally {
    cancelling.value = false;
  }
}

onMounted(load);
onBeforeUnmount(() => booking.clearCompleted());
</script>

<template>
  <main class="page reservations">
    <div v-if="done" class="done">
      <svg aria-hidden="true" width="36" height="36" viewBox="0 0 36 36" fill="none"><circle cx="18" cy="18" r="17" stroke="currentColor" stroke-width="2" /><path d="M11 18.5l5 5 9-10" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
      <div>
        <h1>예매가 완료됐어요</h1>
        <span>예매 번호 {{ done.reservationId }} · {{ doneSeats }}</span>
      </div>
    </div>

    <section class="list">
      <div class="list-head">
        <component :is="done ? 'h2' : 'h1'" class="list-title">내 예매</component>
        <RouterLink class="more" :to="{ name: 'performances' }">다른 공연 보기</RouterLink>
      </div>

      <template v-if="loading">
        <div v-for="n in 2" :key="n" class="skeleton ticket-skeleton" aria-busy="true" />
      </template>
      <p v-else-if="failed" class="empty-text">예매 내역을 불러오지 못했어요.</p>
      <div v-else-if="!reservations.length" class="empty">
        <span>아직 예매한 공연이 없어요.</span>
        <BaseButton size="md" :to="{ name: 'performances' }">공연 보러 가기</BaseButton>
      </div>
      <template v-else>
        <ReservationCard v-for="item in reservations" :key="item.reservationId" :reservation="item" @cancel="asking = $event" />
      </template>
    </section>

    <ConfirmDialog v-if="asking" title="이 예매를 취소할까요?" label="예매 취소 확인" @close="asking = null">
      <div class="ask">
        <span class="ask-title">{{ asking.performanceTitle }}</span>
        <span>{{ formatSchedule(asking.startAt) }} · {{ asking.seats.map((s) => seatName(s.seatCode)).join(', ') }}</span>
      </div>
      <p class="ask-text">취소하면 그 자리는 다시 다른 사람이 고를 수 있어요.</p>
      <template #actions>
        <BaseButton size="md" variant="secondary" @click="asking = null">그대로 둘게요</BaseButton>
        <BaseButton size="md" variant="danger" :disabled="cancelling" @click="confirmCancel">예매 취소</BaseButton>
      </template>
    </ConfirmDialog>
  </main>
</template>

<style scoped>
.reservations {
  max-width: 760px;
  padding: 40px 24px 64px;
  display: flex;
  flex-direction: column;
  gap: 28px;
}
.done {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 20px 22px;
  background: var(--color-success-bg);
  border: 1px solid var(--color-success-border);
  border-radius: var(--radius-card-sm);
  color: var(--color-success-text);
}
.done svg { flex: 0 0 36px; }
.done div { display: flex; flex-direction: column; gap: 2px; font-size: 14px; color: var(--color-success-text); }
.done h1 {
  margin: 0;
  font-size: 22px;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: var(--color-text);
}
.list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.list-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}
.list-title { margin: 0; font-size: 18px; font-weight: 700; }
.more { font-size: 14px; padding: 12px 0; }
.ticket-skeleton { height: 132px; }
.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 56px 24px;
  background: var(--color-card);
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-card);
  font-size: 16px;
  color: var(--color-text-sub);
}
.empty-text { margin: 0; color: var(--color-text-sub); }
.ask {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 12px 14px;
  background: var(--color-soft);
  border-radius: var(--radius-button);
  font-size: 14px;
  color: var(--color-text-sub);
}
.ask-title { font-weight: 700; color: var(--color-text); }
.ask-text { margin: 0; font-size: 14px; color: var(--color-text-sub); }
</style>
