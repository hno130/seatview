<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { fetchSeatComparison } from '@/api/seats';
import { useBookingFlow } from '@/composables/useBookingFlow';
import { useScheduleInfo } from '@/composables/useScheduleInfo';
import { useSeatStatus } from '@/composables/useSeatStatus';
import { useVenue } from '@/composables/useVenue';
import { useChatStore } from '@/stores/chat';
import { useToastStore } from '@/stores/toast';
import { formatWon, gradeLabel, seatName, seatShortName, formatOpenMoment } from '@/utils/format';
import BaseButton from '@/components/common/BaseButton.vue';
import MascotPortrait from '@/components/common/MascotPortrait.vue';
import CompareTable from '@/components/view/CompareTable.vue';
import EvidenceNote from '@/components/view/EvidenceNote.vue';
import GroupSeatChecks from '@/components/view/GroupSeatChecks.vue';
import MetricStats from '@/components/view/MetricStats.vue';
import SeatPickerModal from '@/components/view/SeatPickerModal.vue';
import SeatView3D from '@/components/view/SeatView3D.vue';
import ViewCard from '@/components/view/ViewCard.vue';

const props = defineProps({ scheduleId: { type: String, required: true } });

const route = useRoute();
const router = useRouter();
const chat = useChatStore();
const toast = useToastStore();
const { book, submitting } = useBookingFlow();

const performanceId = computed(() => route.query.performanceId ?? null);
const party = computed(() => Math.max(1, Math.min(4, Number(route.query.party) || 1)));
const codes = computed(() => (route.query.codes ? String(route.query.codes).split(',').filter(Boolean) : []));
const isGroup = computed(() => party.value > 1);

const { performance, schedule, notOpen } = useScheduleInfo(performanceId, () => props.scheduleId);
const { venue } = useVenue(performance);
const { byCode, loading: seatsLoading, error: seatsError, refresh: refreshSeats } = useSeatStatus(() => props.scheduleId);

// ---- 어떤 자리를 보여 줄지 ----
// 1명: codes[0]이 A, codes[1]이 있으면 B.  2~4명: 고른 자리 중 체크한 두 자리까지.
const groupCodes = computed(() => codes.value.slice(0, party.value));
const checked = ref([]);
watch(
  groupCodes,
  (list) => {
    checked.value = list.length > 1 ? [list[0], list[list.length - 1]] : [...list];
  },
  { immediate: true },
);

const slotCodes = computed(() => (isGroup.value ? checked.value : codes.value.slice(0, 2)));
const two = computed(() => slotCodes.value.length === 2);
const missing = computed(() => !codes.value.length || (!seatsLoading.value && codes.value.some((code) => !byCode.value.has(code))));

const priceText = (seat) => (seat ? `${gradeLabel(seat.gradeName)} ${formatWon(seat.price)}` : '');
const slots = computed(() =>
  slotCodes.value.map((code, index) => {
    const seat = byCode.value.get(code);
    const letter = index === 0 ? 'A' : 'B';
    return {
      code,
      seat,
      name: seatName(code),
      priceText: priceText(seat),
      letter,
      tone: isGroup.value ? 'neutral' : index === 0 ? 'a' : 'b',
      bookLabel: isGroup.value ? null : notOpen.value ? openLabel.value : two.value ? `${letter} 자리 예매하기` : '이 자리 예매하기',
      bookVariant: !two.value ? 'primary' : index === 0 ? 'a' : 'b',
      tableName: isGroup.value ? seatShortName(code) : `${letter} 자리`,
    };
  }),
);

// ---- 지표 (비교 API, seatId로 부른다) ----
const metricsByCode = ref(new Map());
watch(
  () => slots.value.map((s) => s.seat?.seatId).filter(Boolean).join(','),
  async (ids) => {
    if (!ids) return;
    try {
      const rows = await fetchSeatComparison(props.scheduleId, ids.split(',').map(Number));
      metricsByCode.value = new Map(rows.map((row) => [row.seatCode, row]));
    } catch (error) {
      toast.show(error.message);
    }
  },
  { immediate: true },
);
const metricsOf = (index) => metricsByCode.value.get(slotCodes.value[index]) ?? null;

// ---- 시선 돌리기: 눈 위치는 그대로, 각도만 (좌우 ±90°, 위 45°, 아래 30°) ----
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const looks = ref([{ yaw: 0, pitch: 0 }, { yaw: 0, pitch: 0 }]);
const sync = ref(true);
const crowd = ref(false);
const dragged = ref(false);

function targets(index) {
  return sync.value && two.value ? [0, 1] : [index];
}
function rotate(index, delta) {
  dragged.value = true;
  const from = looks.value[index];
  const next = { yaw: clamp(from.yaw + delta.yaw, -90, 90), pitch: clamp(from.pitch + delta.pitch, -30, 45) };
  for (const i of targets(index)) looks.value[i] = { ...next };
}
function resetLook(index) {
  for (const i of targets(index)) looks.value[i] = { yaw: 0, pitch: 0 };
}

// ---- 1명: + 로 비교할 자리 더하기 ----
const pickerOpen = ref(false);

function setCodes(next) {
  router.replace({ query: { ...route.query, codes: next.join(',') } });
}
async function openPicker() {
  pickerOpen.value = true;
  await refreshSeats();
}
function pickB(code) {
  pickerOpen.value = false;
  setCodes([codes.value[0], code]);
}
function closeB() {
  looks.value[1] = { yaw: 0, pitch: 0 };
  setCodes([codes.value[0]]);
}

// ---- 예매 ----
const groupSeats = computed(() => groupCodes.value.map((code) => byCode.value.get(code)).filter(Boolean));
const groupTotal = computed(() => groupSeats.value.reduce((sum, seat) => sum + seat.price, 0));
const groupItems = computed(() =>
  groupCodes.value.map((code) => ({ seatCode: code, short: seatShortName(code), priceText: priceText(byCode.value.get(code)) })),
);

// 예매 시작 전에는 시야만 볼 수 있고, 예매 버튼은 시작 시각을 알려 주며 잠겨 있다.
const openLabel = computed(() => (notOpen.value ? `${formatOpenMoment(schedule.value.bookingOpenAt)} 예매 시작` : ''));

function startBooking(seats) {
  if (!performance.value || !schedule.value || !seats.length || notOpen.value) return;
  book({
    scheduleId: Number(props.scheduleId),
    performanceId: Number(performanceId.value),
    performanceTitle: performance.value.title,
    venueName: performance.value.venueName,
    startAt: schedule.value.startAt,
    party: seats.length,
    seats: seats.map(({ seatCode, gradeName, price }) => ({ seatCode, gradeName, price })),
  });
}

const heading = computed(() => {
  if (isGroup.value) return `고른 ${party.value}석 중 두 자리까지 시야를 볼 수 있어요`;
  // 받침이 있으면 '이', 없으면 '가' (무대가 · 스크린이 · 그라운드가 · 코트가)
  const what = venue.value?.focusLabel ?? '무대';
  const subject = `${what}${(what.charCodeAt(what.length - 1) - 0xac00) % 28 ? '이' : '가'}`;
  return two.value ? `두 자리에서 ${subject} 이렇게 보여요` : `이 자리에서 ${subject} 이렇게 보여요`;
});
const backRoute = computed(() => ({
  name: 'seats',
  params: { scheduleId: props.scheduleId },
  query: {
    performanceId: performanceId.value,
    party: party.value,
    codes: (isGroup.value ? groupCodes.value : codes.value.slice(0, 1)).join(','),
  },
}));

// ---- 챗봇: 1명일 때만 "비교에 추가"가 된다 ----
watch(
  [slots, isGroup],
  () => {
    chat.setContext({
      screen: 'view',
      performanceId: performanceId.value,
      scheduleId: Number(props.scheduleId),
      party: party.value,
      selectedSeatIds: slots.value.map((s) => s.seat?.seatId).filter(Boolean),
      canCompare: !isGroup.value,
      onCompare: (code) => pickB(code),
    });
  },
  { immediate: true },
);
onBeforeUnmount(() => chat.resetContext());
</script>

<template>
  <main class="page view-page">
    <div v-if="seatsError || missing" class="blocked">
      <p>{{ seatsError ? '좌석 정보를 불러오지 못했어요.' : '볼 자리를 찾지 못했어요. 좌석을 다시 골라 주세요.' }}</p>
      <BaseButton size="md" :to="{ name: 'seats', params: { scheduleId }, query: { performanceId } }">좌석 고르기</BaseButton>
    </div>

    <template v-else>
      <div class="top">
        <h1>{{ heading }}</h1>
        <div class="toggles">
          <label v-if="two" class="toggle"><input v-model="sync" type="checkbox" />두 화면 같이 돌리기</label>
          <label class="toggle"><input v-model="crowd" type="checkbox" />관객 표시</label>
        </div>
      </div>

      <div v-if="notOpen" class="preview" role="status">
        <strong>예매 시작 전 미리 보기</strong>
        <span>시야를 보고 비교할 수 있어요. 예매는 {{ formatOpenMoment(schedule.bookingOpenAt) }}에 열려요.</span>
      </div>

      <GroupSeatChecks v-if="isGroup" v-model="checked" :seats="groupItems" />

      <div class="views">
        <ViewCard
          v-for="(slot, index) in slots"
          :key="slot.code"
          :name="slot.name"
          :price-text="slot.priceText"
          :tone="slot.tone"
          :letter="!isGroup && two ? slot.letter : null"
          :can-swap="!isGroup && index === 1"
          :book-label="slot.bookLabel"
          :book-variant="slot.bookVariant"
          :book-disabled="submitting || !slot.seat || notOpen"
          :wide="!two && !isGroup"
          @swap="openPicker"
          @close="closeB"
          @book="startBooking([slot.seat])"
        >
          <SeatView3D
            :venue="venue"
            :seat-code="slot.code"
            :yaw="looks[index].yaw"
            :pitch="looks[index].pitch"
            :crowd="crowd"
            :exclude-codes="slotCodes"
            :evidence-grade="performance?.evidenceGrade"
            :reset-label="`${venue?.focusLabel ?? '무대'} 보기`"
            :alt="`${slot.name}에서 본 ${venue?.focusLabel ?? '무대'}. 드래그하거나 화살표 키를 누르면 시선이 돌아가요`"
            :show-hint="!dragged && index === 0"
            :height="two ? 240 : 300"
            @rotate="rotate(index, $event)"
            @reset="resetLook(index)"
          />
        </ViewCard>

        <button v-if="!isGroup && !two" type="button" class="plus" @click="openPicker">
          <span class="compare-art">
            <MascotPortrait character="view" />
            <span class="compare-add" aria-hidden="true">+</span>
          </span>
          <span class="plus-title">다른 자리와 비교하기</span>
          <span class="plus-text">배치도에서 자리를 하나 더 고르면 두 화면을 나란히 보여 줘요.</span>
        </button>
      </div>

      <MetricStats v-if="!two" :metrics="metricsOf(0)" />
      <CompareTable
        v-else
        :a="metricsOf(0)"
        :b="metricsOf(1)"
        :name-a="slots[0].tableName"
        :name-b="slots[1].tableName"
        :colored="!isGroup"
      />

      <EvidenceNote collapsible :grade="performance?.evidenceGrade" :model-url="performance?.modelUrl" />

      <div v-if="isGroup" class="group-bar">
        <span>합계 <strong>{{ party }}석 {{ formatWon(groupTotal) }}</strong></span>
        <span class="group-actions">
          <RouterLink class="text-link" :to="backRoute">자리 다시 고르기</RouterLink>
          <BaseButton :disabled="submitting || groupSeats.length !== party || notOpen" @click="startBooking(groupSeats)">
            {{ notOpen ? openLabel : `${party}석 예매하기 · ${formatWon(groupTotal)}` }}
          </BaseButton>
        </span>
      </div>
      <RouterLink v-else class="text-link back" :to="backRoute">자리 다시 고르기</RouterLink>
    </template>

    <SeatPickerModal
      v-if="pickerOpen && venue?.layout"
      :layout="venue.layout"
      :focus="venue.mapFocus"
      :shapes="venue.mapShapes"
      :focus-label="venue.focusLabel"
      :status-by-code="byCode"
      :a-code="codes[0]"
      :b-code="codes[1] ?? null"
      @pick="pickB"
      @close="pickerOpen = false"
    />
    <p v-else-if="pickerOpen" class="notice" role="status">
      좌석 배치도를 그릴 수 없어서 비교할 자리를 고를 수 없어요. 좌석 생성기가 아직 저장소에 없어요.
    </p>
  </main>
</template>

<style scoped>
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
.view-page {
  max-width: 1200px;
  padding: 20px 40px 96px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 16px;
}
.top h1 {
  margin: 0;
  font-size: 22px;
  font-weight: 800;
  letter-spacing: -0.02em;
}
.toggles {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 20px;
}
.toggle {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  font-size: 14px;
  cursor: pointer;
}
.toggle input {
  width: 18px;
  height: 18px;
  accent-color: var(--color-primary);
}
.views {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  align-items: stretch;
}
.plus {
  flex: 1 1 220px;
  min-height: 220px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding: 24px;
  cursor: pointer;
  background: var(--color-card);
  border: 2px dashed var(--seat-free-border);
  border-radius: var(--radius-card);
}
.plus-title { font-weight: 700; font-size: 17px; }
.plus:hover { border-color: var(--color-accent); background: var(--color-soft); }
.compare-art {
  --mascot-size: 86px;
  position: relative;
}
.compare-add {
  position: absolute;
  display: grid;
  place-items: center;
  right: -3px;
  bottom: 0;
  width: 30px;
  aspect-ratio: 1;
  border: 2px solid var(--color-card);
  border-radius: 50%;
  background: var(--color-primary);
  color: var(--color-on-primary);
  font-size: 21px;
  line-height: 1;
}
.plus-text { font-size: 13px; color: var(--color-text-sub); max-width: 220px; }
.group-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px 20px;
  padding: 16px 20px;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
}
.group-bar strong { font-weight: 800; font-size: 18px; }
.group-actions {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 16px;
}
.back { align-self: flex-start; }
.blocked {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 56px 24px;
  background: var(--color-card);
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-card);
  color: var(--color-text-sub);
}
.blocked p { margin: 0; }
@media (max-width: 640px) {
  .view-page { padding: 16px 20px 96px; }
}
</style>
