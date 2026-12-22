<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useScheduleInfo } from '@/composables/useScheduleInfo';
import { useSeatStatus } from '@/composables/useSeatStatus';
import { useVenue } from '@/composables/useVenue';
import { useChatStore } from '@/stores/chat';
import { formatOpenMoment, formatSchedule } from '@/utils/format';
import { clearPreviewPicks, readPreviewPicks, savePreviewPicks } from '@/utils/previewPicks';
import BaseButton from '@/components/common/BaseButton.vue';
import VvsMascot from '@/components/common/VvsMascot.vue';
import PartySelector from '@/components/seat/PartySelector.vue';
import SeatLegend from '@/components/seat/SeatLegend.vue';
import SeatMap from '@/components/seat/SeatMap.vue';
import SelectedSeatList from '@/components/seat/SelectedSeatList.vue';
import VenueState from '@/components/seat/VenueState.vue';

const props = defineProps({ scheduleId: { type: String, required: true } });

const route = useRoute();
const router = useRouter();
const chat = useChatStore();

const performanceId = computed(() => route.query.performanceId ?? null);
const { performance, schedule, notOpen, error: infoError } = useScheduleInfo(performanceId, () => props.scheduleId);
const { venue, loading: venueLoading, error: venueError } = useVenue(performance);
const { byCode, loading: seatsLoading, error: seatsError } = useSeatStatus(() => props.scheduleId, { poll: true });

const clampParty = (n) => Math.max(1, Math.min(4, Number(n) || 1));
const codesFromQuery = (value) => (value ? String(value).split(',').filter(Boolean) : []);

// 처음 값은 주소에서 읽는다 (S04에서 돌아오거나, 선점에 실패해 돌아온 경우).
// 주소에 고른 자리가 없으면, 예매 시작 전에 미리 골라 둔 자리를 다시 가져온다.
const queryCodes = codesFromQuery(route.query.codes);
const remembered = queryCodes.length ? null : readPreviewPicks(props.scheduleId);
const party = ref(clampParty(remembered?.party ?? route.query.party));
const picked = ref((remembered?.codes ?? queryCodes).slice(0, party.value));
const notice = ref(codesFromQuery(route.query.lost).length ? '방금 다른 사람이 골랐어요. 다른 자리를 골라 주세요.' : '');

function toggle(code) {
  if (picked.value.includes(code)) {
    picked.value = picked.value.filter((c) => c !== code);
    notice.value = '';
    return;
  }
  if (picked.value.length >= party.value) {
    notice.value = `${party.value}석까지 고를 수 있어요. 고른 자리를 다시 누르면 풀려요.`;
    return;
  }
  picked.value = [...picked.value, code];
  notice.value = '';
}

// 인원을 줄이면 나중에 고른 자리부터 풀린다.
watch(party, (n) => {
  picked.value = picked.value.slice(0, n);
  notice.value = '';
});

// 고른 자리가 HELD나 SOLD로 바뀌면 그 자리만 푼다.
watch(byCode, (map) => {
  if (!map.size) return;
  const stillFree = picked.value.filter((code) => map.get(code)?.status === 'AVAILABLE');
  if (stillFree.length !== picked.value.length) {
    picked.value = stillFree;
    notice.value = '방금 다른 사람이 골랐어요';
  }
});

// 고른 내용을 주소에 남겨서 새로 고침하거나 돌아와도 유지한다.
watch([party, picked], () => {
  router.replace({
    query: {
      performanceId: performanceId.value,
      party: party.value,
      ...(picked.value.length ? { codes: picked.value.join(',') } : {}),
    },
  });
});

// 예매 시작 전에는 고른 자리를 기억해 두고, 예매가 열린 뒤에는 한 번 가져온 것으로 끝낸다.
watch(
  [party, picked, notOpen, schedule],
  () => {
    if (!schedule.value) return;
    if (notOpen.value) savePreviewPicks(props.scheduleId, party.value, picked.value);
    else clearPreviewPicks(props.scheduleId);
  },
  { immediate: true },
);
const previewText = computed(() =>
  notOpen.value ? `예매는 ${formatOpenMoment(schedule.value.bookingOpenAt)}에 열려요.` : '',
);

const recommendedCodes = computed(() =>
  chat.recommendedScheduleId === Number(props.scheduleId) ? chat.recommendedCodes : [],
);
const pickedSeats = computed(() => picked.value.map((code) => byCode.value.get(code)).filter(Boolean));
const ready = computed(() => picked.value.length === party.value);
const viewRoute = computed(() => ({
  name: 'seat-view',
  params: { scheduleId: props.scheduleId },
  query: { performanceId: performanceId.value, party: party.value, codes: picked.value.join(',') },
}));
const helpText = computed(() =>
  party.value === 1
    ? '한 자리를 고르면 시야를 볼 수 있어요. 다른 자리와의 비교는 다음 화면의 + 버튼으로 해요.'
    : `${party.value}석을 모두 골라야 시야를 볼 수 있어요. 다음 화면에서 두 자리까지 시야를 확인해요.`,
);
const subtitle = computed(() =>
  performance.value && schedule.value ? `${performance.value.title} · ${formatSchedule(schedule.value.startAt)}` : '',
);

// 챗봇: 이 화면에서는 바로 추천하고, 추천 자리를 배치도에 표시한다.
watch(
  [party, pickedSeats, performanceId],
  () => {
    chat.setContext({
      screen: 'seats',
      performanceId: performanceId.value,
      scheduleId: Number(props.scheduleId),
      party: party.value,
      selectedSeatIds: pickedSeats.value.map((s) => s.seatId),
    });
  },
  { immediate: true },
);
onBeforeUnmount(() => chat.resetContext());
</script>

<template>
  <main class="page seats">
    <section class="map-side">
      <div class="toolbar">
        <PartySelector v-model="party" />
        <span class="subtitle">{{ subtitle }}</span>
      </div>

      <div v-if="notOpen" class="preview" role="status">
        <strong>예매 시작 전 미리 보기</strong>
        <span>{{ previewText }} 자리를 미리 고르고 시야를 확인해 보세요. 고른 자리는 이 브라우저에 기억해 둬요.</span>
      </div>

      <div class="map-card">
        <SeatMap
          v-if="venue?.layout && !seatsLoading && !seatsError"
          :layout="venue.layout"
          :focus="venue.mapFocus"
          :shapes="venue.mapShapes"
          :focus-label="venue.focusLabel"
          :status-by-code="byCode"
          :picked-codes="picked"
          :recommended-codes="recommendedCodes"
          @pick="toggle"
        />
        <p v-else-if="seatsError || infoError" class="state">
          {{ (seatsError || infoError).code === 'NOT_FOUND' ? '회차를 찾지 못했어요.' : '좌석 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.' }}
        </p>
        <VenueState v-else :loading="venueLoading || seatsLoading" :error="venueError" />
      </div>

      <SeatLegend mode="select" />
    </section>

    <aside class="side">
      <h2>고른 자리 {{ picked.length }}/{{ party }}</h2>
      <SelectedSeatList :seats="pickedSeats" />
      <div v-if="notice.startsWith('방금 다른 사람이')" class="taken" role="status">
        <VvsMascot state="taken" :width="170" alt="" />
        <p>{{ notice }}</p>
      </div>
      <p v-else-if="notice" class="notice" role="status">{{ notice }}</p>
      <p v-if="remembered && !notice" class="notice" role="status">미리 골라 둔 자리를 불러왔어요.</p>
      <p class="help">{{ helpText }}</p>
      <BaseButton block :to="viewRoute" :disabled="!ready">{{ party }}석 시야 보기</BaseButton>
      <RouterLink v-if="performanceId" class="text-link back" :to="{ name: 'performance', params: { performanceId } }">회차 다시 고르기</RouterLink>
    </aside>
  </main>
</template>

<style scoped>
.taken {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-top: 12px;
  padding: 12px 16px;
  background: var(--color-warn-bg);
  border: 1px solid var(--color-warn-border);
  border-radius: var(--radius-card-sm);
  color: var(--color-warn-text);
}
.taken p { margin: 0; font-weight: 700; }
.preview {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  padding: 12px 16px;
  border-radius: var(--radius-button);
  background: var(--color-info-bg);
  border: 1px solid var(--color-info-border);
  font-size: 14px;
}
.seats {
  max-width: 1200px;
  padding: 20px 40px 48px;
  display: flex;
  flex-wrap: wrap;
  gap: 32px;
  align-items: flex-start;
}
.map-side {
  flex: 999 1 560px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 16px;
}
.subtitle {
  color: var(--color-text-sub);
  font-size: 13px;
}
.map-card {
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  padding: 20px 16px 24px;
}
.state {
  margin: 0;
  padding: 56px 24px;
  text-align: center;
  color: var(--color-text-sub);
}
.side {
  flex: 1 1 280px;
  max-width: 340px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.side h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
}
.help {
  margin: 0;
  color: var(--color-text-sub);
  font-size: 13px;
}
.back {
  align-self: center;
  padding: 12px;
}
@media (max-width: 640px) {
  .seats { padding: 16px 20px 40px; }
  .side { max-width: none; }
}
</style>
