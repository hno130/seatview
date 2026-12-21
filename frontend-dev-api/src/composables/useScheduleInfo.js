import { computed, ref, toValue, watch } from 'vue';
import { fetchPerformance, fetchSchedules } from '@/api/performances';

/** 좌석·시야 화면이 쓰는 공연과 회차 정보 (제목, 장소, 근거 등급, 시작 시각) */
export function useScheduleInfo(performanceId, scheduleId) {
  const performance = ref(null);
  const schedules = ref([]);
  const error = ref(null);
  const loading = ref(true);

  const schedule = computed(
    () => schedules.value.find((s) => s.scheduleId === Number(toValue(scheduleId))) ?? null,
  );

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

  return { performance, schedule, loading, error, reload: load };
}
