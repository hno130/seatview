<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { cancelReservation, confirmPayment, fetchReservation } from '@/api/bookings';
import { useBookingStore } from '@/stores/booking';
import { useToastStore } from '@/stores/toast';
import { formatSchedule, formatWon, gradeLabel, seatName } from '@/utils/format';
import BaseButton from '@/components/common/BaseButton.vue';
import HoldTimer from '@/components/booking/HoldTimer.vue';

const props = defineProps({ reservationId: { type: String, required: true } });

const router = useRouter();
const booking = useBookingStore();
const toast = useToastStore();

// 이 화면에 들어온 시점에 예매는 확정(선점)돼 있다. 내용은 서버의 예매(GET /reservations/{id})로 그린다.
const reservation = ref(null);
const loading = ref(true);
const expired = ref(false);
const paying = ref(false);
const leaving = ref(false);

const seatCount = computed(() => reservation.value?.seats.length ?? 0);
// 예매 응답에는 회차 번호가 없다. 방금 선점하고 온 경우에만 스토어의 값으로 좌석 화면 주소를 만든다.
const seatsRoute = computed(() => {
  const saved = booking.hold?.reservationId === Number(props.reservationId) ? booking.hold : null;
  if (!saved) return { name: 'performances' };
  return {
    name: 'seats',
    params: { scheduleId: saved.scheduleId },
    query: { performanceId: saved.performanceId, party: seatCount.value },
  };
});

async function load() {
  loading.value = true;
  try {
    const found = await fetchReservation(props.reservationId);
    if (found.status === 'CONFIRMED') {
      await router.replace({ name: 'reservations' });
      return;
    }
    if (found.status === 'CANCELLED') return;
    expired.value = found.status === 'EXPIRED';
    reservation.value = found;
  } catch (error) {
    // 없는 예매(404)와 남의 예매(403)는 아래의 빈 화면으로 안내한다.
    if (![401, 403, 404].includes(error.status)) toast.show(error.message);
  } finally {
    loading.value = false;
  }
}
onMounted(load);

// TODO(문구 확인): 아래 안내 문구는 예전 흐름 그대로다. 팀 확인 전까지 목업대로 둔다.
const bannerTitle = computed(() => {
  if (expired.value) return '선점 시간이 끝났어요';
  return seatCount.value > 1 ? `${seatCount.value}석을 잡아 두었어요` : '이 자리를 잡아 두었어요';
});
const bannerText = computed(() =>
  expired.value
    ? '자리가 다시 풀렸어요. 좌석 배치도에서 다시 골라 주세요.'
    : '시간 안에 결제를 확정하지 않으면 자리가 다시 풀려요.',
);

async function pay() {
  if (paying.value || expired.value) return;
  paying.value = true; // 응답이 올 때까지 버튼을 꺼서 두 번 눌리지 않게 한다.
  try {
    const paid = await confirmPayment(props.reservationId);
    booking.complete(paid);
    await router.replace({ name: 'reservations', query: { done: props.reservationId } });
  } catch (error) {
    if (error.code === 'HOLD_EXPIRED') {
      expired.value = true;
    } else if (error.code === 'ALREADY_PROCESSED') {
      toast.show(error.message);
      await router.replace({ name: 'reservations' });
    } else if (error.status !== 401) {
      toast.show(error.message);
    }
    paying.value = false;
  }
}

async function cancel() {
  if (leaving.value) return;
  leaving.value = true;
  const target = seatsRoute.value;
  try {
    await cancelReservation(props.reservationId);
  } catch (error) {
    if (error.status === 401) return;
    // 취소하지 못해도 선점은 만료 시각이 지나면 스스로 풀린다.
  }
  booking.clearHold();
  await router.replace(target);
}

async function pickAgain() {
  const target = seatsRoute.value;
  booking.clearHold();
  await router.replace(target);
}
</script>

<template>
  <main class="page payment">
    <div v-if="loading" class="skeleton loading" aria-busy="true" />
    <div v-else-if="!reservation" class="empty">
      <p>확인할 예매가 없어요. 이미 취소했거나 없는 예매예요.</p>
      <BaseButton size="md" :to="{ name: 'reservations' }">내 예매 보기</BaseButton>
    </div>

    <template v-else>
      <div class="banner">
        <div class="banner-text">
          <span class="banner-title">{{ bannerTitle }}</span>
          <span>{{ bannerText }}</span>
        </div>
        <HoldTimer :held-until="reservation.expiresAt" @expire="expired = true" />
      </div>

      <section class="card">
        <!-- TODO(문구 확인): 화면 제목 -->
        <h1>예매 내용을 확인해 주세요</h1>
        <dl>
          <dt>공연</dt>
          <dd>{{ reservation.performanceTitle }}</dd>
          <dt>장소</dt>
          <dd>{{ reservation.venueName }}</dd>
          <dt>회차</dt>
          <dd>{{ formatSchedule(reservation.startAt) }}</dd>
          <dt>좌석</dt>
          <dd class="seat-lines">
            <span v-for="seat in reservation.seats" :key="seat.seatCode">{{ seatName(seat.seatCode) }} ({{ gradeLabel(seat.gradeName) }})</span>
          </dd>
        </dl>
        <div class="total">
          <span>결제할 금액</span>
          <strong>{{ formatWon(reservation.totalPrice) }}</strong>
        </div>
      </section>

      <!-- TODO(문구 확인): 시연용 안내 -->
      <p class="demo">시연용 서비스라 실제 결제는 하지 않아요. 결제 확정을 누르면 바로 예매가 끝나요.</p>

      <div class="actions">
        <template v-if="!expired">
          <BaseButton class="main-action" size="lg" :disabled="paying" @click="pay">결제 확정</BaseButton>
          <!-- TODO(문구 확인): 보조 버튼 -->
          <BaseButton class="sub-action" size="lg" variant="secondary" :disabled="paying || leaving" @click="cancel">취소하고 좌석으로</BaseButton>
        </template>
        <template v-else>
          <BaseButton class="main-action" size="lg" disabled>결제 확정</BaseButton>
          <BaseButton class="sub-action" size="lg" @click="pickAgain">자리 다시 고르기</BaseButton>
        </template>
      </div>
    </template>
  </main>
</template>

<style scoped>
.payment {
  max-width: 720px;
  padding: 40px 24px 64px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 16px 20px;
  background: var(--color-warn-bg);
  border: 1px solid var(--color-warn-border);
  border-radius: var(--radius-card-sm);
}
.banner-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 14px;
  color: var(--color-warn-text);
}
.banner-title {
  font-weight: 700;
  font-size: 15px;
  color: var(--color-text);
}
.card {
  display: flex;
  flex-direction: column;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  overflow: hidden;
}
.card h1 {
  margin: 0;
  padding: 22px 24px 14px;
  font-size: 22px;
  font-weight: 800;
  letter-spacing: -0.02em;
}
dl {
  margin: 0;
  padding: 0 24px 8px;
  display: grid;
  grid-template-columns: 110px minmax(0, 1fr);
}
dt,
dd {
  margin: 0;
  padding: 12px 0;
  border-top: 1px solid var(--color-divider);
}
dt { color: var(--color-text-sub); }
dd { font-weight: 500; }
.seat-lines {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-weight: 700;
}
.total {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 18px 24px;
  background: var(--color-soft);
  border-top: 1px solid var(--color-border);
  font-weight: 700;
}
.total strong { font-size: 24px; font-weight: 800; }
.demo {
  margin: 0;
  font-size: 13px;
  color: var(--color-text-sub);
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
.main-action { flex: 2 1 240px; min-height: 54px; }
.sub-action { flex: 1 1 160px; min-height: 54px; }
.loading {
  height: 360px;
  border-radius: var(--radius-card);
}
.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 56px 24px;
  background: var(--color-card);
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-card);
  color: var(--color-text-sub);
  text-align: center;
}
.empty p { margin: 0; }
</style>
