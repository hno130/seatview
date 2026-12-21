import { computed, onBeforeUnmount, onMounted, ref, toValue } from 'vue';
import { fetchSeats } from '@/api/seats';

const POLL_MS = 5000;

/**
 * 회차의 좌석 상태. poll이 켜져 있으면 화면이 열려 있는 동안 5초마다 다시 받고, 떠나면 멈춘다.
 * 좌석 코드를 그대로 키로 쓴다.
 */
export function useSeatStatus(scheduleId, { poll = false } = {}) {
  const seats = ref([]);
  const loading = ref(true);
  const error = ref(null);
  let timer = null;
  let stopped = false;

  const byCode = computed(() => new Map(seats.value.map((seat) => [seat.seatCode, seat])));
  const byId = computed(() => new Map(seats.value.map((seat) => [seat.seatId, seat])));

  async function refresh() {
    try {
      const next = await fetchSeats(toValue(scheduleId));
      if (stopped) return;
      seats.value = next;
      error.value = null;
    } catch (e) {
      if (!stopped) error.value = e;
    } finally {
      loading.value = false;
    }
  }

  async function tick() {
    if (!document.hidden) await refresh();
    if (!stopped) timer = setTimeout(tick, POLL_MS);
  }

  onMounted(async () => {
    await refresh();
    if (poll && !stopped) timer = setTimeout(tick, POLL_MS);
  });

  onBeforeUnmount(() => {
    stopped = true;
    clearTimeout(timer);
  });

  return { seats, byCode, byId, loading, error, refresh };
}
