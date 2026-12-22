import { ref, watch } from 'vue';
import { defineStore } from 'pinia';
import { session } from '@/utils/storage';

const KEY = 'vvs.booking';

function read() {
  try {
    return JSON.parse(session.get(KEY)) ?? {};
  } catch {
    return {};
  }
}

// 예매 흐름이 화면 사이에 넘기는 값. 새로 고침에도 남도록 sessionStorage에 함께 둔다.
export const useBookingStore = defineStore('booking', () => {
  const saved = read();

  /** 예매하려던 내용 (S04 → S05 → 선점). { scheduleId, performanceId, performanceTitle, venueName, startAt, party, seats: [{ seatCode, gradeName, price }] } */
  const intent = ref(saved.intent ?? null);
  /** 선점해 둔 예매. intent의 내용 + { reservationId, seatCodes, totalPrice, heldUntil }. S06이 좌석 화면으로 돌아갈 주소를 만들 때 쓴다 */
  const hold = ref(saved.hold ?? null);
  /** 방금 결제를 확정한 예매 (S07의 완료 안내). { reservationId, seatCodes } */
  const completed = ref(saved.completed ?? null);

  watch(
    [intent, hold, completed],
    () => session.set(KEY, JSON.stringify({ intent: intent.value, hold: hold.value, completed: completed.value })),
    { deep: true },
  );

  function setIntent(value) {
    intent.value = value;
  }

  function setHold(response) {
    hold.value = { ...intent.value, ...response };
    intent.value = null;
  }

  function clearHold() {
    hold.value = null;
  }

  /** 결제 확정 응답(예매)을 받아 완료 안내에 쓸 값을 남긴다 */
  function complete(reservation) {
    completed.value = { reservationId: reservation.reservationId, seatCodes: reservation.seats.map((s) => s.seatCode) };
    hold.value = null;
  }

  function clearCompleted() {
    completed.value = null;
  }

  return { intent, hold, completed, setIntent, setHold, clearHold, complete, clearCompleted };
});
