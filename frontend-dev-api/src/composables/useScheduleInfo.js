import { computed, onScopeDispose, ref, toValue, watch } from 'vue';
import { fetchPerformance, fetchSchedules } from '@/api/performances';
import { toDate } from '@/utils/format';

/** 좌석·시야 화면이 쓰는 공연과 회차 정보 (제목, 장소, 근거 등급, 시작 시각) */
export function useScheduleInfo(performanceId, scheduleId) {
  const performance = ref(null);
  const schedules = ref([]);
  const error = ref(null);
  const loading = ref(true);

  const schedule = computed(
    () => schedules.value.find((s) => s.scheduleId === Number(toValue(scheduleId))) ?? null,
  );

  // 예매 시작 전인지. 화면을 열어 둔 채 시작 시각이 지나면 스스로 바뀌도록 시각을 주기적으로 다시 본다.
  const now = ref(Date.now());
  const clock = setInterval(() => {
    now.value = Date.now();
  }, 5000);
  onScopeDispose(() => clearInterval(clock));
  const notOpen = computed(() => Boolean(schedule.value) && toDate(schedule.value.bookingOpenAt).getTime() > now.value);

  async function load() {
    const id = toValue(performanceId);
    loading.value = true;
    error.value = null;
    try {
      if (!id) throw new Error('missing performanceId');
      [performance.value, schedules.value] = await Promise.all([fetchPerformance(id), fetchSchedules(id)]);
    } catch (e) {
      error.value = e;
    } finally {
      loading.value = false;
    }
  }

  watch(() => toValue(performanceId), load, { immediate: true });

  return { performance, schedule, notOpen, loading, error, reload: load };
}
