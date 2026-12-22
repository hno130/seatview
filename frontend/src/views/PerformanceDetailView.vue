<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { fetchGrades, fetchPerformance, fetchSchedules } from '@/api/performances';
import { useChatStore } from '@/stores/chat';
import { useToastStore } from '@/stores/toast';
import { formatOpenAt, formatOpenMoment, formatSchedule, formatScheduleDate, formatScheduleTime, formatWon, gradeLabel, toDate } from '@/utils/format';
import BaseButton from '@/components/common/BaseButton.vue';
import PosterBlock from '@/components/common/PosterBlock.vue';
import EvidenceNote from '@/components/view/EvidenceNote.vue';

const props = defineProps({ performanceId: { type: String, required: true } });

const router = useRouter();
const toast = useToastStore();
const chat = useChatStore();

const performance = ref(null);
const grades = ref([]);
const schedules = ref([]);
const loading = ref(true);
const pickedId = ref(null);

// 백엔드는 공연 상세, 회차, 가격 등급을 따로 준다.
async function load() {
  loading.value = true;
  pickedId.value = null;
  try {
    [performance.value, schedules.value, grades.value] = await Promise.all([
      fetchPerformance(props.performanceId),
      fetchSchedules(props.performanceId),
      fetchGrades(props.performanceId),
    ]);
  } catch (error) {
    if (error.code === 'NOT_FOUND') {
      toast.show('공연을 찾지 못했어요. 공연 목록으로 돌아왔어요.');
      router.replace({ name: 'performances' });
    } else {
      toast.show(error.message, { action: { label: '다시 시도', handler: load } });
    }
  } finally {
    loading.value = false;
  }
}

watch(() => props.performanceId, load, { immediate: true });

const scheduleItems = computed(() => {
  const now = new Date();
  return schedules.value.map((s) => {
    const notOpen = toDate(s.bookingOpenAt) > now;
    const ended = toDate(s.startAt) <= now;
    const soldOut = !notOpen && !ended && s.remainingSeats === 0;
    let right = `남은 좌석 ${s.remainingSeats.toLocaleString('ko-KR')}석`;
    if (notOpen) right = formatOpenAt(s.bookingOpenAt);
    // TODO(문구 확인): 예매가 끝난 회차와 매진 회차의 문구는 목업에 없다.
    else if (ended) right = '예매 종료';
    else if (soldOut) right = '매진';
    return {
      ...s,
      date: formatScheduleDate(s.startAt),
      time: formatScheduleTime(s.startAt),
      right,
      notOpen,
      // 예매 시작 전 회차는 고를 수 있다(좌석 미리 보기). 끝났거나 매진된 회차만 잠근다.
      closed: ended || soldOut,
    };
  });
});

const picked = computed(() => scheduleItems.value.find((s) => s.scheduleId === pickedId.value) ?? null);
const seatsRoute = computed(() =>
  picked.value
    ? { name: 'seats', params: { scheduleId: picked.value.scheduleId }, query: { performanceId: props.performanceId } }
    : null,
);

// 챗봇은 이 화면에서 회차부터 묻는다.
watch(
  scheduleItems,
  (items) => {
    chat.setContext({
      screen: 'detail',
      performanceId: Number(props.performanceId),
      schedules: items.filter((s) => !s.closed && !s.notOpen).map((s) => ({ scheduleId: s.scheduleId, label: formatSchedule(s.startAt) })),
    });
  },
  { immediate: true },
);
onBeforeUnmount(() => chat.resetContext());
</script>

<template>
  <main class="page detail">
    <template v-if="loading">
      <div class="skeleton poster-skeleton" aria-busy="true" aria-label="공연 정보를 불러오는 중이에요" />
      <div class="skeleton info-skeleton" />
    </template>
    <template v-else-if="performance">
      <PosterBlock class="poster" large :title="performance.title" :poster-url="performance.posterUrl" />

      <div class="info">
        <div class="head">
          <h1>{{ performance.title }}</h1>
          <p>{{ performance.venueName }} · {{ performance.runningMinutes }}분 · {{ performance.totalSeats?.toLocaleString('ko-KR') }}석</p>
          <p v-if="performance.description">{{ performance.description }}</p>
        </div>

        <EvidenceNote :grade="performance.evidenceGrade" :model-url="performance.modelUrl" />

        <section class="block">
          <h2>가격</h2>
          <div class="grades">
            <div v-for="grade in grades" :key="grade.gradeId" class="grade">
              <span class="grade-name">{{ gradeLabel(grade.name) }}</span>
              <span class="grade-price">{{ formatWon(grade.price) }}</span>
            </div>
          </div>
        </section>

        <section class="block">
          <h2>회차 선택</h2>
          <p v-if="!scheduleItems.length" class="empty">등록된 회차가 없어요.</p>
          <div class="schedules">
            <button
              v-for="s in scheduleItems"
              :key="s.scheduleId"
              type="button"
              class="schedule"
              :class="{ 'is-on': s.scheduleId === pickedId, 'is-closed': s.closed, 'is-soon': s.notOpen }"
              :disabled="s.closed"
              :aria-pressed="s.scheduleId === pickedId"
              @click="pickedId = s.scheduleId"
            >
              <span class="schedule-when">
                <span class="schedule-date">{{ s.date }}</span>
                <span class="schedule-time">{{ s.time }}</span>
              </span>
              <span class="schedule-right">{{ s.right }}</span>
            </button>
          </div>
        </section>

        <div class="cta">
          <BaseButton :to="seatsRoute" :disabled="!picked">{{ picked?.notOpen ? '좌석 미리 보기' : '좌석 고르기' }}</BaseButton>
          <span v-if="picked?.notOpen" class="cta-text">
            예매는 {{ formatOpenMoment(picked.bookingOpenAt) }}에 열려요. 그 전에 자리와 시야를 미리 볼 수 있어요.
          </span>
          <span v-else-if="picked" class="cta-text">선택한 회차: {{ picked.date }} {{ picked.time }}</span>
          <span v-else class="cta-text">회차를 먼저 골라 주세요</span>
        </div>
      </div>
    </template>
  </main>
</template>

<style scoped>
.detail {
  max-width: 1120px;
  padding: 40px 40px 64px;
  display: flex;
  flex-wrap: wrap;
  gap: 40px;
  align-items: flex-start;
}
.poster,
.poster-skeleton {
  flex: 0 0 320px;
}
.poster-skeleton { height: 440px; }
.info-skeleton { flex: 999 1 480px; height: 440px; }
.info {
  flex: 999 1 480px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 28px;
}
.head {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.head h1 {
  margin: 0;
  font-size: 30px;
  font-weight: 800;
  letter-spacing: -0.03em;
}
.head p {
  margin: 0;
  color: var(--color-text-sub);
}
.block {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.block h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
}
.grades {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 12px;
}
.grade {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 14px 16px;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-button);
}
.grade-name { font-weight: 700; }
.grade-price { color: var(--color-text-sub); font-size: 14px; }
.schedules {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.schedule {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 60px;
  padding: 12px 18px;
  text-align: left;
  cursor: pointer;
  border-radius: var(--radius-button);
  background: var(--color-card);
  border: 2px solid var(--color-border);
}
.schedule.is-on {
  background: var(--color-info-bg);
  border-color: var(--color-b);
}
.schedule.is-closed {
  background: var(--color-pill-gray-bg);
  border-color: var(--color-pill-gray-bg);
  cursor: not-allowed;
}
.schedule-when { display: flex; flex-direction: column; }
.schedule-date { font-weight: 700; }
.schedule-time { color: var(--color-text-sub); font-size: 13px; }
.schedule-right { color: var(--color-text-sub); font-size: 14px; }
.schedule.is-closed .schedule-right { font-weight: 700; }
.cta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
}
.cta-text,
.empty {
  margin: 0;
  color: var(--color-text-sub);
  font-size: 14px;
}
@media (max-width: 640px) {
  .detail { padding: 24px 20px 48px; gap: 24px; }
  .poster, .poster-skeleton { flex-basis: 100%; height: 260px; }
}
</style>
