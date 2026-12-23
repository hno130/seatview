<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { cancelReservation, confirmPayment, fetchReservation, readyPayment } from '@/api/bookings';
import { USE_MOCK } from '@/api/http';
import { isUserCancel, mountTossWidgets, openTossWindow, tossEnabled, tossMode, tossTestMode } from '@/payment/toss';
import { useBookingStore } from '@/stores/booking';
import { useToastStore } from '@/stores/toast';
import { formatSchedule, formatWon, gradeLabel, seatName } from '@/utils/format';
import BaseButton from '@/components/common/BaseButton.vue';
import VvsMascot from '@/components/common/VvsMascot.vue';
import MascotPortrait from '@/components/common/MascotPortrait.vue';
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
  if (reservation.value && !expired.value) await mountWidgets();
}
onMounted(load);

// ---- 토스 결제 ----
// 위젯 키면 이 화면에 결제 수단 고르는 칸을 그리고, 결제창 키면 버튼을 누를 때 토스 창을 띄운다.
const useWidget = tossEnabled && tossMode === 'widget';
let widgets = null;
const widgetReady = ref(!useWidget);
const widgetError = ref('');

async function mountWidgets() {
  if (!useWidget || widgets) return;
  widgetError.value = '';
  await nextTick(); // 위젯을 넣을 칸이 그려진 다음에
  try {
    widgets = await mountTossWidgets({
      amount: reservation.value.totalPrice,
      methodSelector: '#toss-methods',
      agreementSelector: '#toss-agreement',
    });
    widgetReady.value = true;
  } catch (error) {
    widgetError.value = error.message || '결제 수단을 불러오지 못했어요.';
  }
}
onBeforeUnmount(() => widgets?.destroy());

const orderName = computed(() => {
  const title = reservation.value?.performanceTitle ?? '공연 예매';
  return `${title} ${seatCount.value}석`.slice(0, 100);
});
const payLabel = computed(() => (tossEnabled ? `${formatWon(reservation.value?.totalPrice ?? 0)} 결제하기` : '결제 확정'));
// 개발 서버에서 토스 키 없이 실제 백엔드에 붙어 있으면 결제창이 조용히 빠진다. 그 이유를 화면에 알려 준다.
const missingTossKey = import.meta.env.DEV && !USE_MOCK && !tossEnabled;
const payNote = computed(() => {
  if (!tossEnabled) return '시연용 서비스라 실제 결제는 하지 않아요. 결제 확정을 누르면 바로 예매가 끝나요.';
  return tossTestMode
    ? '토스페이먼츠 테스트 결제예요. 결제 과정은 실제와 같지만 돈은 나가지 않아요.'
    : '토스페이먼츠로 결제해요. 결제를 마치면 이 사이트로 돌아와 예매가 끝나요.';
});

/** 서버에서 주문 번호와 금액을 받아 토스 결제를 연다. 결제가 되면 토스가 /payments/success로 화면을 옮긴다 */
async function payWithToss() {
  const order = await readyPayment(props.reservationId);
  const request = { reservationId: props.reservationId, orderId: order.orderId, orderName: orderName.value, amount: order.amount };
  try {
    if (useWidget) await widgets.request(request);
    else await openTossWindow(request);
  } catch (error) {
    // 창을 그냥 닫은 것은 오류가 아니다. 그 밖에는 토스가 준 안내를 보여 준다.
    if (!isUserCancel(error)) toast.show(error.message || '결제를 시작하지 못했어요. 다시 시도해 주세요.');
  }
}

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
    if (tossEnabled) {
      await payWithToss();
      paying.value = false; // 결제창을 닫고 돌아온 경우 다시 누를 수 있게
      return;
    }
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
      <VvsMascot state="empty" :width="240" alt="" />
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
      <div v-if="expired" class="expired-art"><VvsMascot state="expired" :width="300" alt="" /></div>

      <section class="card">
        <!-- TODO(문구 확인): 화면 제목 -->
        <div class="receipt-title">
          <MascotPortrait v-if="!expired" character="seat" />
          <h1>예매 내용을 확인해 주세요</h1>
        </div>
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

      <section v-if="useWidget && !expired" class="card widget" aria-label="결제 수단">
        <div id="toss-methods" />
        <div id="toss-agreement" />
        <p v-if="widgetError" class="widget-error">
          {{ widgetError }}
          <button type="button" class="retry" @click="mountWidgets">다시 불러오기</button>
        </p>
        <p v-else-if="!widgetReady" class="widget-loading" aria-busy="true">결제 수단을 불러오는 중이에요.</p>
      </section>

      <p v-if="missingTossKey" class="key-missing" role="alert">
        토스 클라이언트 키가 없어서 결제창 없이 모의 결제로 진행해요.
        <code>frontend/.env.local</code>에 <code>VITE_TOSS_CLIENT_KEY</code>를 넣고 개발 서버를 다시 켜 주세요.
      </p>
      <p class="demo">{{ payNote }}</p>

      <div class="actions">
        <template v-if="!expired">
          <BaseButton class="main-action" size="lg" :disabled="paying || !widgetReady" @click="pay">{{ payLabel }}</BaseButton>
          <!-- TODO(문구 확인): 보조 버튼 -->
          <BaseButton class="sub-action" size="lg" variant="secondary" :disabled="paying || leaving" @click="cancel">취소하고 좌석으로</BaseButton>
        </template>
        <template v-else>
          <BaseButton class="main-action" size="lg" disabled>{{ payLabel }}</BaseButton>
          <BaseButton class="sub-action" size="lg" @click="pickAgain">자리 다시 고르기</BaseButton>
        </template>
      </div>
    </template>
  </main>
</template>

<style scoped>
.expired-art { display: flex; justify-content: center; }
.receipt-title {
  --mascot-size: clamp(44px, 8vw, 58px);
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 20px 24px 12px;
}
.empty p { margin-top: 16px !important; }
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
  font-size: clamp(18px, 4vw, 22px);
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
/* 토스 결제위젯은 흰 바탕으로 그려져서 칸도 흰색으로 둔다 */
.widget {
  background: #ffffff;
  color: #14171f;
  min-height: 120px;
}
.widget-loading,
.widget-error {
  margin: 0;
  padding: 24px;
  font-size: 14px;
  color: #4a5160;
}
.retry {
  margin-left: 8px;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  font-weight: 700;
  color: #14171f;
  text-decoration: underline;
  cursor: pointer;
}
.key-missing {
  margin: 0;
  padding: 12px 14px;
  background: var(--color-warn-bg);
  border: 1px solid var(--color-warn-border);
  border-radius: var(--radius-card-sm);
  font-size: 13px;
  line-height: 1.6;
  color: var(--color-warn-text);
}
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
