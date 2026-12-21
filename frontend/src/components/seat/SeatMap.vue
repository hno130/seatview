<script setup>
import { computed } from 'vue';
import { parseSeatCode, seatName } from '@/utils/format';

const props = defineProps({
  /** 좌석 위치: [{ seatCode, x, y, kind }] (x, y는 0~1, 좌석 생성기의 seat.map) */
  layout: { type: Array, required: true },
  /** 좌석 상태 API 응답을 좌석 코드로 찾는 Map */
  statusByCode: { type: Map, required: true },
  /** 주황색(고른 자리 / A 자리)으로 칠할 좌석 코드 */
  pickedCodes: { type: Array, default: () => [] },
  /** 파란색(B 자리)으로 칠할 좌석 코드 */
  compareCode: { type: String, default: null },
  /** AI 추천 자리 */
  recommendedCodes: { type: Array, default: () => [] },
  /** 누를 수 없게 잠글 좌석 코드 (팝업에서 지금 보고 있는 A 자리) */
  lockedCodes: { type: Array, default: () => [] },
  /** 주황색 자리를 부르는 이름: S03은 "고른 자리", 팝업은 "지금 보고 있는 A 자리" */
  pickedLabel: { type: String, default: '고른 자리' },
  /** md: 큰 판(S03), sm: 작은 판(팝업). 좌석 칸 크기는 좌석 간격에 맞춰 정해진다 */
  size: { type: String, default: 'md' },
});
const emit = defineEmits(['pick']);

const items = computed(() => {
  const picked = new Set(props.pickedCodes);
  const recommended = new Set(props.recommendedCodes);
  const locked = new Set(props.lockedCodes);
  return props.layout.map((seat) => {
    const name = seatName(seat.seatCode);
    const style = { left: `${seat.x * 100}%`, top: `${seat.y * 100}%` };
    if (seat.kind === 'WHEELCHAIR') return { ...seat, wheelchair: true, name, style };
    const status = props.statusByCode.get(seat.seatCode)?.status;
    let state = 'free';
    let suffix = '';
    if (picked.has(seat.seatCode)) [state, suffix] = ['picked', ` (${props.pickedLabel})`];
    else if (seat.seatCode === props.compareCode) [state, suffix] = ['compare', ' (B 자리)'];
    else if (status === 'SOLD') [state, suffix] = ['sold', ' (예매됨)'];
    else if (status === 'HELD') [state, suffix] = ['held', ' (다른 사람이 선택 중)'];
    else if (status !== 'AVAILABLE') [state, suffix] = ['sold', ' (고를 수 없음)'];
    else if (recommended.has(seat.seatCode)) [state, suffix] = ['ai', ' (AI 추천 자리)'];
    return {
      ...seat,
      name,
      style,
      state,
      label: name + suffix,
      disabled: state === 'sold' || state === 'held' || locked.has(seat.seatCode),
    };
  });
});

// 좌석 크기: 같은 열 이웃 좌석 간격(중앙값)의 80%. 판 너비에 대한 비율이라 판이 커지고 작아져도 겹치지 않는다.
const PLANE_ASPECT = 4 / 3;
const seatWidth = computed(() => {
  const rows = new Map();
  for (const seat of props.layout) {
    const { floor, section, row, number, wheelchair } = parseSeatCode(seat.seatCode);
    if (wheelchair) continue;
    const key = `${floor}-${section}-${row}`;
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push({ number, x: seat.x * PLANE_ASPECT, y: seat.y });
  }
  const gaps = [];
  for (const row of rows.values()) {
    row.sort((p, q) => p.number - q.number);
    for (let i = 1; i < row.length; i += 1) {
      if (row[i].number - row[i - 1].number === 1) gaps.push(Math.hypot(row[i].x - row[i - 1].x, row[i].y - row[i - 1].y));
    }
  }
  if (!gaps.length) return null;
  gaps.sort((p, q) => p - q);
  const pitch = gaps[Math.floor(gaps.length / 2)] / PLANE_ASPECT; // 판 너비에 대한 비율
  return `${(pitch * 0.8 * 100).toFixed(3)}%`;
});

// 구역 이름은 그 구역 좌석들의 가운데 위에 둔다.
const sectionLabels = computed(() => {
  const groups = new Map();
  for (const seat of props.layout) {
    const { floor, section } = parseSeatCode(seat.seatCode);
    const key = `${floor}-${section}`;
    const g = groups.get(key) ?? { key, text: `${floor.replace('F', '층')} ${section}구역`, minX: 1, maxX: 0, minY: 1 };
    g.minX = Math.min(g.minX, seat.x);
    g.maxX = Math.max(g.maxX, seat.x);
    g.minY = Math.min(g.minY, seat.y);
    groups.set(key, g);
  }
  return [...groups.values()].map((g) => ({
    key: g.key,
    text: g.text,
    style: { left: `${((g.minX + g.maxX) / 2) * 100}%`, top: `${g.minY * 100}%` },
  }));
});
</script>

<template>
  <div class="scroll">
    <div class="map" :class="`map--${size}`">
      <div class="stage">무대</div>
      <div class="plane" :style="seatWidth ? { '--seat-size': seatWidth } : null">
        <span v-for="label in sectionLabels" :key="label.key" class="section" :style="label.style">{{ label.text }}</span>
        <template v-for="seat in items" :key="seat.seatCode">
          <span v-if="seat.wheelchair" class="seat seat--wheel" role="img" :aria-label="seat.name" :title="seat.name" :style="seat.style" />
          <button
            v-else
            type="button"
            class="seat"
            :class="`seat--${seat.state}`"
            :style="seat.style"
            :disabled="seat.disabled"
            :aria-label="seat.label"
            :aria-pressed="seat.state === 'picked' || seat.state === 'compare'"
            :title="seat.label"
            @click="emit('pick', seat.seatCode)"
          />
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.scroll {
  overflow-x: auto;
}
.map {
  --seat-size: 14px;
  min-width: 780px;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0 12px;
}
.map--sm {
  --seat-size: 12px;
  min-width: 700px;
}
.stage {
  width: 420px;
  height: 34px;
  margin-bottom: 30px;
  border-radius: 6px;
  background: var(--color-primary);
  color: var(--color-on-primary);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.3em;
}
.map--sm .stage {
  width: 360px;
  height: 28px;
  font-size: 12px;
}
.plane {
  position: relative;
  width: 100%;
  aspect-ratio: 4 / 3;
}
.section {
  position: absolute;
  transform: translate(-50%, -26px);
  font-size: 12px;
  font-weight: 700;
  color: var(--color-text-sub);
  white-space: nowrap;
}
.seat {
  position: absolute;
  width: var(--seat-size);
  height: auto;
  aspect-ratio: 1;   /* 너비가 판에 대한 %라서 높이는 비율로 맞춘다 */
  padding: 0;
  transform: translate(-50%, -50%);
  border-radius: 3px;
  cursor: pointer;
  background: var(--seat-free-bg);
  border: 1px solid var(--seat-free-border);
}
.seat:disabled { cursor: not-allowed; }
.seat--picked { background: var(--color-a); border-color: var(--color-a); }
.seat--compare { background: var(--color-b); border-color: var(--color-b); }
.seat--sold { background: var(--seat-sold); border-color: var(--seat-sold); }
.seat--held { background: var(--seat-held); border-color: var(--seat-held); }
.seat--ai { background: var(--seat-ai-bg); border: 2px solid var(--seat-ai-border); }
.seat--wheel { background: var(--seat-wheel-bg); border: 1px dashed var(--seat-wheel-border); cursor: default; }
.seat:focus-visible { z-index: 1; }
</style>
