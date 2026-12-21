import { ref, shallowRef, toValue, watch } from 'vue';
import { loadVenue } from '@/venue/venue';

/** 공연 상세의 장소 정보로 객석(2D 위치, 3D용 객체)을 준비한다. */
export function useVenue(performance) {
  const venue = shallowRef(null);
  const loading = ref(true);
  const error = ref(null);

  watch(
    () => toValue(performance),
    async (value) => {
      if (!value) return;
      loading.value = true;
      error.value = null;
      try {
        venue.value = await loadVenue({ modelUrl: value.modelUrl, layout: value.layout });
      } catch (e) {
        error.value = e;
      } finally {
        loading.value = false;
      }
    },
    { immediate: true },
  );

  return { venue, loading, error };
}
