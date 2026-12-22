<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { confirmTossPayment } from '@/api/bookings';
import { useBookingStore } from '@/stores/booking';
import BaseButton from '@/components/common/BaseButton.vue';
import VvsMascot from '@/components/common/VvsMascot.vue';
import { mascotStateFor } from '@/utils/mascotState';

// 토스가 결제 뒤에 돌려보내는 화면.
// - /payments/success?reservationId&paymentKey&orderId&amount : 서버에 승인을 요청한다. 이때 실제로 결제가 된다.
// - /payments/fail?reservationId&code&message : 결제창에서 실패했거나 사용자가 그만둔 경우.
const props = defineProps({ result: { type: String, required: true } });

const route = useRoute();
const router = useRouter();
const booking = useBookingStore();

const one = (value) => (Array.isArray(value) ? value[0] : value) ?? '';
const reservationId = computed(() => one(route.query.reservationId));

/** 'confirming' | 'failed' */
const state = ref(props.result === 'success' ? 'confirming' : 'failed');
const title = ref('결제하지 못했어요');
const text = ref('');
/** 자리가 아직 잡혀 있어서 다시 결제할 수 있는지 */
const canRetry = ref(true);
/** 실패 화면에 보여 줄 마스코트 장면 */
const scene = ref('fail');

function showFailure({ code, message }) {
  state.value = 'failed';
  canRetry.value = true;
  // 직접 그만둔 것은 실패가 아니라서 사과하는 그림 대신 기본 그림을 쓴다
  scene.value = code === 'PAY_PROCESS_CANCELED' || code === 'USER_CANCEL' ? 'basic' : mascotStateFor({ code });
  if (code === 'HOLD_EXPIRED') {
    title.value = '선점 시간이 끝났어요';
    text.value = '결제하는 동안 자리를 잡아 둔 시간이 지났어요. 결제는 되지 않았어요. 좌석을 다시 골라 주세요.';
    canRetry.value = false;
  } else if (code === 'PAYMENT_AMOUNT_MISMATCH') {
    text.value = '결제 금액이 예매 금액과 달라서 결제를 멈췄어요. 결제는 되지 않았어요. 다시 시도해 주세요.';
  } else if (code === 'PAYMENT_FAILED') {
    text.value = '카드사나 토스에서 결제를 승인하지 않았어요. 결제는 되지 않았어요. 다른 결제 수단으로 다시 시도해 주세요.';
  } else if (code === 'PAY_PROCESS_CANCELED' || code === 'USER_CANCEL') {
    title.value = '결제를 그만두었어요';
    text.value = '결제창을 닫아서 결제하지 않았어요. 자리는 선점 시간이 끝날 때까지 잡혀 있어요.';
  } else if (code === 'NOT_FOUND' || code === 'FORBIDDEN') {
    text.value = '결제할 예매를 찾지 못했어요.';
    canRetry.value = false;
  } else if (code === 'NETWORK_ERROR') {
    title.value = '결제 결과를 확인하지 못했어요';
    text.value = '서버 응답을 받지 못했어요. 결제가 됐을 수도 있으니 내 예매에서 먼저 확인해 주세요.';
    canRetry.value = false;
  } else {
    // 토스가 준 안내(예: 한도 초과, 카드 정보 오류)는 그대로 보여 준다
    text.value = message || '결제를 끝내지 못했어요. 다시 시도해 주세요.';
  }
}

async function confirm() {
  const paymentKey = one(route.query.paymentKey);
  const orderId = one(route.query.orderId);
  const amount = Number(one(route.query.amount));
  if (!paymentKey || !orderId || !Number.isFinite(amount)) {
    showFailure({ message: '결제 정보가 빠져 있어서 결제를 끝내지 못했어요. 다시 시도해 주세요.' });
    return;
  }
  try {
    const paid = await confirmTossPayment({ paymentKey, orderId, amount });
    booking.complete(paid);
    await router.replace({ name: 'reservations', query: { done: paid.reservationId } });
  } catch (error) {
    if (error.status === 401) return; // 로그인 화면으로 넘어간다
    if (error.code === 'ALREADY_PROCESSED') {
      // 새로 고침으로 승인을 두 번 요청한 경우: 이미 끝난 예매다
      await router.replace({ name: 'reservations' });
      return;
    }
    showFailure(error);
  }
}

onMounted(() => {
  if (props.result === 'success') confirm();
  else showFailure({ code: one(route.query.code), message: one(route.query.message) });
});
</script>

<template>
  <main class="page result">
    <section v-if="state === 'confirming'" class="box" aria-busy="true">
      <VvsMascot state="loading" :width="280" alt="" />
      <h1>결제를 확인하고 있어요</h1>
      <p>잠시만 기다려 주세요. 이 화면을 닫거나 새로 고치지 마세요.</p>
    </section>

    <section v-else class="box">
      <VvsMascot :state="scene" :width="280" alt="" />
      <h1>{{ title }}</h1>
      <p>{{ text }}</p>
      <div class="actions">
        <BaseButton v-if="canRetry && reservationId" size="md" :to="{ name: 'payment', params: { reservationId } }">다시 결제하기</BaseButton>
        <BaseButton v-else-if="!canRetry" size="md" :to="{ name: 'performances' }">공연 목록으로</BaseButton>
        <BaseButton size="md" variant="secondary" :to="{ name: 'reservations' }">내 예매 보기</BaseButton>
      </div>
    </section>
  </main>
</template>

<style scoped>
.result {
  max-width: 560px;
  padding: 64px 24px;
}
.box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 48px 28px;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  text-align: center;
}
.box h1 {
  margin: 0;
  font-size: 22px;
  font-weight: 800;
  letter-spacing: -0.02em;
}
.box p {
  margin: 0;
  font-size: 14px;
  line-height: 1.6;
  color: var(--color-text-sub);
}
.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-top: 12px;
}
.spinner {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 3px solid var(--color-border);
  border-top-color: var(--color-primary);
  animation: spin 0.9s linear infinite;
}
@keyframes spin {
  to { transform: rotate(360deg); }
}
@media (prefers-reduced-motion: reduce) {
  .spinner { animation-duration: 3s; }
}
</style>
