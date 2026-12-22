<script setup>
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { formatOpenDay, formatWon } from '@/utils/format';
import PosterBlock from './PosterBlock.vue';

const props = defineProps({
  performance: { type: Object, required: true },
  tone: { type: Number, default: 0 },
});

// 백엔드 status: ON_SALE(예매 중), SOLD_OUT(매진), NOT_OPEN(예매 시작 전), CLOSED(예매할 회차 없음)
const view = computed(() => {
  const p = props.performance;
  switch (p.status) {
    case 'ON_SALE':
      return { line: `회차 ${p.openScheduleCount}개 · ${formatWon(p.minPrice)}부터`, pill: '예매 중', onSale: true };
    case 'SOLD_OUT':
      return { line: '남은 좌석 없음', pill: '매진' };
    case 'NOT_OPEN':
      return { line: '예매 시작 전', pill: p.nextOpenAt ? formatOpenDay(p.nextOpenAt) : '예매 시작 전' };
    default:
      // TODO(문구 확인): CLOSED 상태는 목업에 없다.
      return { line: '예매할 수 있는 회차가 없어요', pill: '예매 종료' };
  }
});

const tag = computed(() => (view.value.onSale ? RouterLink : 'div'));
const attrs = computed(() =>
  view.value.onSale ? { to: { name: 'performance', params: { performanceId: props.performance.performanceId } } } : {},
);
</script>

<template>
  <component :is="tag" v-bind="attrs" class="card">
    <PosterBlock :title="performance.title" :poster-url="performance.posterUrl" :tone="tone">
      <h3 class="title">{{ performance.title }}</h3>
    </PosterBlock>
    <div class="body">
      <span class="sub">{{ performance.venueName }} · {{ performance.runningMinutes }}분</span>
      <span class="sub">{{ view.line }}</span>
      <span class="pill" :class="{ 'pill--on': view.onSale }">{{ view.pill }}</span>
    </div>
  </component>
</template>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  text-decoration: none;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  overflow: hidden;
  color: var(--color-text);
}
a.card:hover {
  border-color: var(--color-accent);
  color: var(--color-text);
}
.body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 18px 20px 20px;
}
.title {
  margin: 0;
  font-weight: 800;
  font-size: clamp(20px, 2.1vw, 31px);
  letter-spacing: -0.035em;
  line-height: 1.23;
}
.sub {
  color: var(--color-text-sub);
  font-size: 14px;
}
.pill {
  margin-top: auto;
  align-self: flex-start;
  padding: 6px 12px;
  border-radius: var(--radius-pill);
  background: var(--color-pill-gray-bg);
  color: var(--color-text-sub);
  font-size: 13px;
  font-weight: 700;
}
.pill--on {
  background: var(--color-accent-bg);
  color: var(--color-accent);
}
.sub + .sub { margin-bottom: 8px; }
</style>
