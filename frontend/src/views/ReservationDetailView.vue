<script setup>
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { fetchReservation } from '@/api/bookings';
import { fetchPerformance, fetchPerformances } from '@/api/performances';
import { useVenue } from '@/composables/useVenue';
import { formatSchedule, formatWon, gradeLabel, seatName } from '@/utils/format';
import BaseButton from '@/components/common/BaseButton.vue';
import VvsMascot from '@/components/common/VvsMascot.vue';
import EvidenceNote from '@/components/view/EvidenceNote.vue';
import SeatView3D from '@/components/view/SeatView3D.vue';
import { mascotStateFor } from '@/utils/mascotState';

// 내 예매에서 예매 하나를 눌렀을 때: 예매 정보와 그 자리에서 보이는 시야.
const props = defineProps({ reservationId: { type: String, required: true } });

const STATUS = {
  CONFIRMED: { label: '예매 완료', off: false },
  PENDING: { label: '결제 대기', off: false },
  EXPIRED: { label: '시간 만료', off: true },
  CANCELLED: { label: '취소됨', off: true },
};

const reservation = ref(null);
const loading = ref(true);
const error = ref(null);

/**
 * 시야를 그리려면 공연장 3D 정보(공연 상세의 modelUrl)가 필요한데, 예매 응답에는 공연 번호가 없다.
 * 공연 목록에서 제목과 공연장 이름이 같은 공연을 찾아 그 상세를 쓴다.
 */
const performance = shallowRef(null);
const viewFailed = ref(false);
const { venue, loading: venueLoading, error: venueError } = useVenue(performance);

async function findPerformance(found) {
  try {
    const list = await fetchPerformances();
    const same = list.filter((p) => p.title === found.performanceTitle);
    const match = same.find((p) => p.venueName === found.venueName) ?? same[0];
    if (!match) {
      viewFailed.value = true;
      return;
    }
    performance.value = await fetchPerformance(match.performanceId);
  } catch {
    viewFailed.value = true;
  }
}

async function load() {
  loading.value = true;
  error.value = null;
  viewFailed.value = false;
  try {
    reservation.value = await fetchReservation(props.reservationId);
  } catch (e) {
    if (e.status !== 401) error.value = e;
    return;
  } finally {
    loading.value = false;
  }
  findPerformance(reservation.value);
}
onMounted(load);

const state = computed(() => STATUS[reservation.value?.status] ?? STATUS.CANCELLED);
const pending = computed(() => reservation.value?.status === 'PENDING');
const seats = computed(() => reservation.value?.seats ?? []);

// 여러 자리를 예매했으면 자리를 골라서 본다.
// 자리를 바꾸면 3D 화면을 새로 만든다(같은 캔버스에 다시 그리면 그래픽 연결이 끊겨 그리지 못한다)
const current = ref(0);
const seat = computed(() => seats.value[current.value] ?? null);
const look = ref({ yaw: 0, pitch: 0 });
const crowd = ref(false);
const dragged = ref(false);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
function rotate(delta) {
  dragged.value = true;
  look.value = { yaw: clamp(look.value.yaw + delta.yaw, -90, 90), pitch: clamp(look.value.pitch + delta.pitch, -30, 45) };
}
watch(current, () => { look.value = { yaw: 0, pitch: 0 }; });

const focus = computed(() => venue.value?.focusLabel ?? '무대');
const canDraw = computed(() => Boolean(venue.value?.generated && venue.value?.sceneKit));
const viewNote = computed(() => {
  if (viewFailed.value || venueError.value) return '이 공연장의 시야 정보를 불러오지 못했어요. 예매 정보는 위 내용 그대로예요.';
  if (!performance.value || venueLoading.value) return '좌석 시야를 준비하고 있어요…';
  if (!canDraw.value) return '이 공연장은 3D 시야를 그릴 수 없어요.';
  return '';
});
</script>

<template>
  <main class="page detail">
    <RouterLink class="back" :to="{ name: 'reservations' }">← 내 예매</RouterLink>

    <div v-if="loading" class="skeleton loading" aria-busy="true" aria-label="예매 정보를 불러오는 중이에요" />

    <section v-else-if="error || !reservation" class="box">
      <VvsMascot :state="mascotStateFor(error)" :width="260" alt="" />
      <h1>{{ error?.code === 'NOT_FOUND' || error?.code === 'FORBIDDEN' ? '예매를 찾지 못했어요' : '예매 정보를 불러오지 못했어요' }}</h1>
      <div class="actions">
        <BaseButton size="md" variant="secondary" @click="load">다시 시도</BaseButton>
        <BaseButton size="md" :to="{ name: 'reservations' }">내 예매로</BaseButton>
      </div>
    </section>

    <template v-else>
      <section class="card" aria-labelledby="detail-title">
        <span class="status" :class="{ 'status--off': state.off, 'status--wait': pending }">{{ state.label }}</span>
        <h1 id="detail-title">{{ reservation.performanceTitle }}</h1>
        <dl class="rows">
          <div><dt>예매 번호</dt><dd>{{ reservation.reservationId }}</dd></div>
          <div><dt>일시</dt><dd>{{ formatSchedule(reservation.startAt) }}</dd></div>
          <div><dt>장소</dt><dd>{{ reservation.venueName }}</dd></div>
          <div>
            <dt>좌석</dt>
            <dd>
              <span v-for="item in seats" :key="item.seatCode" class="seat-line">
                {{ seatName(item.seatCode) }} · {{ gradeLabel(item.gradeName) }} {{ formatWon(item.price) }}
              </span>
            </dd>
          </div>
          <div class="total"><dt>{{ reservation.status === 'CONFIRMED' ? '결제 금액' : '금액' }}</dt><dd>{{ formatWon(reservation.totalPrice) }}</dd></div>
        </dl>
        <div v-if="pending" class="actions actions--left">
          <BaseButton size="md" :to="{ name: 'payment', params: { reservationId: reservation.reservationId } }">결제하기</BaseButton>
        </div>
      </section>

      <section v-if="seat" class="card" aria-labelledby="view-title">
        <div class="view-head">
          <h2 id="view-title">내 자리에서 보이는 {{ focus }}</h2>
          <label v-if="canDraw" class="toggle"><input v-model="crowd" type="checkbox" />관객 표시</label>
        </div>

        <div v-if="seats.length > 1" class="tabs" role="tablist" aria-label="볼 자리">
          <button
            v-for="(item, index) in seats"
            :key="item.seatCode"
            type="button"
            role="tab"
            class="tab"
            :class="{ 'is-on': index === current }"
            :aria-selected="index === current"
            @click="current = index"
          >{{ seatName(item.seatCode) }}</button>
        </div>
        <p v-else class="seat-name">{{ seatName(seat.seatCode) }}</p>

        <p v-if="viewNote" class="view-note" role="status">{{ viewNote }}</p>
        <SeatView3D
          v-else
          :key="seat.seatCode"
          :venue="venue"
          :seat-code="seat.seatCode"
          :yaw="look.yaw"
          :pitch="look.pitch"
          :crowd="crowd"
          :exclude-codes="seats.map((item) => item.seatCode)"
          :evidence-grade="performance?.evidenceGrade"
          :reset-label="`${focus} 보기`"
          :alt="`${seatName(seat.seatCode)}에서 본 ${focus}. 드래그하거나 화살표 키를 누르면 시선이 돌아가요`"
          :show-hint="!dragged"
          :height="360"
          @rotate="rotate"
          @reset="look = { yaw: 0, pitch: 0 }"
        />
        <EvidenceNote v-if="!viewNote" collapsible :grade="performance?.evidenceGrade" :model-url="performance?.modelUrl" />
      </section>
    </template>
  </main>
</template>

<style scoped>
.detail {
  max-width: 760px;
  padding: 32px 24px 72px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.back { align-self: flex-start; padding: 8px 0; font-size: 14px; color: var(--color-text-sub); }
.back:hover { color: var(--color-text); }
.loading { height: 320px; }
.card,
.box {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 24px;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
}
.box { align-items: center; padding: 48px 28px; text-align: center; }
.box h1 { margin: 0; font-size: 20px; font-weight: 800; }
h1 { margin: 0; font-size: clamp(20px, 4vw, 24px); font-weight: 800; letter-spacing: -0.02em; }
h2 { margin: 0; font-size: 18px; font-weight: 700; }
.status {
  align-self: flex-start;
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  background: var(--color-success-bg);
  color: var(--color-success-text);
  font-size: 12px;
  font-weight: 700;
}
.status--off { background: var(--color-pill-gray-bg); color: var(--color-text-sub); }
.status--wait { background: var(--color-warn-bg); color: var(--color-warn-text); }
.rows { display: flex; flex-direction: column; margin: 0; }
.rows > div {
  display: flex;
  gap: 16px;
  padding: 12px 0;
  border-top: 1px solid var(--color-divider);
  font-size: 15px;
}
.rows dt { flex: 0 0 84px; color: var(--color-text-sub); }
.rows dd { margin: 0; min-width: 0; }
.seat-line { display: block; }
.seat-line + .seat-line { margin-top: 4px; }
.total dd { font-weight: 800; }
.actions { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; }
.actions--left { justify-content: flex-start; }
.view-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 14px; color: var(--color-text-sub); cursor: pointer; }
.tabs { display: flex; flex-wrap: wrap; gap: 8px; }
.tab {
  min-height: 40px;
  padding: 0 14px;
  border: 1px solid var(--color-border-nav);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--color-text-sub);
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}
.tab.is-on { border-color: var(--color-accent); background: var(--color-accent-bg); color: var(--color-text); font-weight: 700; }
.seat-name { margin: 0; font-size: 14px; color: var(--color-text-sub); }
.view-note {
  margin: 0;
  padding: 40px 16px;
  border-radius: var(--radius-card-sm);
  background: var(--color-soft);
  text-align: center;
  font-size: 14px;
  color: var(--color-text-sub);
}
</style>
