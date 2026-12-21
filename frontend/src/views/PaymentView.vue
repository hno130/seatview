<script setup>
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { confirmPayment, releaseHold } from '@/api/bookings';
import { useBookingStore } from '@/stores/booking';
import { useToastStore } from '@/stores/toast';
import { formatSchedule, formatWon, gradeLabel, seatName, toDate } from '@/utils/format';
import BaseButton from '@/components/common/BaseButton.vue';
import HoldTimer from '@/components/booking/HoldTimer.vue';

const props = defineProps({ reservationId: { type: String, required: true } });

const router = useRouter();
const booking = useBookingStore();
const toast = useToastStore();

// 이 화면에 들어온 시점에 예매는 확정(선점)돼 있다. 내용은 선점 응답과 함께 스토어에 있다.
const hold = computed(() => (booking.hold?.reservationId === Number(props.reservationId) ? booking.hold : null));
const expired = ref(hold.value ? toDate(hold.value.heldUntil) <= new Date() : false);
const paying = ref(false);
const leaving = ref(false);

const seatCount = computed(() => hold.value?.seats.length ?? 0);
const seatsRoute = computed(() => ({
  name: 'seats',
  params: { scheduleId: hold.value.scheduleId },
  query: { performanceId: hold.value.performanceId, party: seatCount.value },
}));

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
    await confirmPayment(hold.value);
    booking.complete();
    await router.replace({ name: 'reservations', query: { done: props.reservationId } });
  } catch (error) {
    if (error.code === 'HOLD_EXPIRED') expired.value = true;
    else if (error.status !== 401) toast.show(error.message);
    paying.value = false;
  }
}

async function cancel() {
  if (leaving.value) return;
  leaving.value = true;
  const target = seatsRoute.value;
  try {
    await releaseHold(hold.value);
  } catch {
    // 선점은 만료 시각이 지나면 스스로 풀린다.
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
    <div v-if="!hold" class="empty">
      <p>확인할 예매가 없어요. 이미 결제했거나 선점 시간이 끝났을 수 있어요.</p>
      <BaseButton size="md" :to="{ name: 'reservations' }">내 예매 보기</BaseButton>
    </div>

    <template v-else>
      <div class="banner">
        <div class="banner-text">
          <span class="banner-title">{{ bannerTitle }}</span>
          <span>{{ bannerText }}</span>
        </div>
        <HoldTimer :held-until="hold.heldUntil" @expire="expired = true" />
      </div>

      <section class="card">
        <!-- TODO(문구 확인): 화면 제목 -->
        <h1>예매 내용을 확인해 주세요</h1>
        <dl>
          <dt>공연</dt>
          <dd>{{ hold.performanceTitle }}</dd>
          <dt>장소</dt>
          <dd>{{ hold.venueName }}</dd>
          <dt>회차</dt>
          <dd>{{ formatSchedule(hold.startAt) }}</dd>
          <dt>좌석</dt>
          <dd class="seat-lines">
            <span v-for="seat in hold.seats" :key="seat.seatCode">{{ seatName(seat.seatCode) }} ({{ gradeLabel(seat.gradeName) }})</span>
          </dd>
        </dl>
        <div class="total">
          <span>결제할 금액</span>
          <strong>{{ formatWon(hold.totalPrice) }}</strong>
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
