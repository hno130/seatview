import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { holdSeats } from '@/api/bookings';
import { useAuthStore } from '@/stores/auth';
import { useBookingStore } from '@/stores/booking';
import { useToastStore } from '@/stores/toast';

/**
 * "예매하기" 이후의 길: 비로그인이면 S05, 로그인했으면 선점(= 예매 확정) 후 S06, 못 잡으면 S03.
 */
export function useBookingFlow() {
  const route = useRoute();
  const router = useRouter();
  const auth = useAuthStore();
  const booking = useBookingStore();
  const toast = useToastStore();
  const submitting = ref(false);

  function seatsRoute(intent, lostCodes = []) {
    const kept = intent.seats.map((s) => s.seatCode).filter((code) => !lostCodes.includes(code));
    return {
      name: 'seats',
      params: { scheduleId: intent.scheduleId },
      query: {
        performanceId: intent.performanceId,
        party: intent.party,
        ...(kept.length ? { codes: kept.join(',') } : {}),
        ...(lostCodes.length ? { lost: lostCodes.join(',') } : {}),
      },
    };
  }

  /** 스토어에 둔 예매 내용으로 선점 요청을 보낸다 (인원 수만큼 한 번에, 전부 아니면 전부). */
  async function submitHold() {
    const intent = booking.intent;
    if (!intent || submitting.value) return;
    submitting.value = true;
    try {
      const response = await holdSeats(intent.scheduleId, intent.seats.map((s) => s.seatCode));
      booking.setHold(response);
      await router.replace({ name: 'payment', params: { reservationId: response.reservationId } });
    } catch (error) {
      if (error.status === 401) return; // 인터셉터가 로그인 화면으로 보낸다. 예매 내용은 스토어에 남는다.
      toast.show(error.message);
      if (error.status === 409 || error.status === 404) {
        booking.setIntent(null);
        await router.replace(seatsRoute(intent, error.seatCodes ?? []));
      }
    } finally {
      submitting.value = false;
    }
  }

  /** S04의 예매 버튼 */
  async function book(intent) {
    booking.setIntent(intent);
    if (!auth.isLoggedIn) {
      await router.push({ name: 'login', query: { redirect: route.fullPath } });
      return;
    }
    await submitHold();
  }

  return { book, submitHold, submitting, seatsRoute };
}
