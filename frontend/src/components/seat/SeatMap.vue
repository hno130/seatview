<script setup>
import { computed, ref, watch } from 'vue';
import { parseSeatCode, seatName, sectionName } from '@/utils/format';

const props = defineProps({
  /** 좌석 위치: [{ seatCode, x, y, kind }] (x, y는 0~1, 좌석 생성기의 seat.map) */
  layout: { type: Array, required: true },
  /** 좌석 상태 API 응답을 좌석 코드로 찾는 Map */
  statusByCode: { type: Map, required: true },
  /** 빨간색(고른 자리 / A 자리)으로 칠할 좌석 코드 */
  pickedCodes: { type: Array, default: () => [] },
  /** 파란색(B 자리)으로 칠할 좌석 코드 */
  compareCode: { type: String, default: null },
  /** AI 추천 자리 */
  recommendedCodes: { type: Array, default: () => [] },
  /** 누를 수 없게 잠글 좌석 코드 (팝업에서 지금 보고 있는 A 자리) */
  lockedCodes: { type: Array, default: () => [] },
  /** 빨간색 자리를 부르는 이름: S03은 "고른 자리", 팝업은 "지금 보고 있는 A 자리" */
  pickedLabel: { type: String, default: '고른 자리' },
  /** md: 큰 판(S03), sm: 작은 판(팝업). 좌석 칸 크기는 좌석 간격에 맞춰 정해진다 */
  size: { type: String, default: 'md' },
  /** 관객이 바라보는 것의 이름: 무대 · 스크린 · 코트 · 그라운드 */
  focusLabel: { type: String, default: '무대' },
  /** 체육관·경기장처럼 객석이 둘러싼 곳에서 무대·경기장이 있는 점 { label, x, y }. 없으면 판 위쪽 띠로 보여 준다 */
  focus: { type: Object, default: null },
  /** 경기장·코트·무대의 윤곽: [{ material, open, points: [{x, y}] }] (x, y는 0~1). 구역 평면도의 바탕으로 그린다 */
  shapes: { type: Array, default: () => [] },
});
const emit = defineEmits(['pick']);

const PLANE_ASPECT = 4 / 3;
const ZONE_LIMIT = 4000;   // 좌석이 이보다 많으면 구역을 먼저 고른다(좌석 칸을 한꺼번에 다 그리면 너무 작고 느리다)
const MIN_PITCH = { md: 13, sm: 11 }; // 이웃 좌석 사이 최소 간격(px). 이보다 좁아지면 판을 넓혀 옆으로 민다

const zoned = computed(() => props.layout.length > ZONE_LIMIT);
const activeZone = ref(null);
const activeFloor = ref(null);
watch(() => props.layout, () => { activeZone.value = null; activeFloor.value = null; });

const zoneKey = (seatCode) => {
  const { floor, section } = parseSeatCode(seatCode);
  return `${floor}-${section}`;
};

/** 구역 목록: 가운데 점, 남은 자리 수, 고른 자리·추천 자리가 있는지 */
const zones = computed(() => {
  const picked = new Set([...props.pickedCodes, ...(props.compareCode ? [props.compareCode] : [])]);
  const recommended = new Set(props.recommendedCodes);
  const groups = new Map();
  for (const seat of props.layout) {
    const key = zoneKey(seat.seatCode);
    let g = groups.get(key);
    if (!g) {
      const { floor, section } = parseSeatCode(seat.seatCode);
      g = { key, floor, section, text: sectionName(floor, section), sx: 0, sy: 0, n: 0, free: 0, picked: 0, ai: 0, minX: 1, maxX: 0, minY: 1, rows: new Map() };
      groups.set(key, g);
    }
    g.sx += seat.x; g.sy += seat.y; g.n += 1;
    if (zoned.value) {
      const rowKey = seat.rowIndex ?? 0;
      if (!g.rows.has(rowKey)) g.rows.set(rowKey, []);
      g.rows.get(rowKey).push(seat);
    }
    g.minX = Math.min(g.minX, seat.x); g.maxX = Math.max(g.maxX, seat.x); g.minY = Math.min(g.minY, seat.y);
    if (props.statusByCode.get(seat.seatCode)?.status === 'AVAILABLE') g.free += 1;
    if (picked.has(seat.seatCode)) g.picked += 1;
    if (recommended.has(seat.seatCode)) g.ai += 1;
  }
  return [...groups.values()].map((g) => ({ ...g, x: g.sx / g.n, y: g.sy / g.n }));
});

// ---- 구역 평면도 (좌석이 많은 곳의 첫 화면) ----
// 구역마다 좌석이 놓인 자리를 따라 테두리를 그려, 실제 스탠드 모양대로 놓인 평면도 위에서 구역을 누른다.
const PLAN_W = 1000 * PLANE_ASPECT; // SVG 좌표: 가로 1333, 세로 1000
const PLAN_H = 1000;
const FLOOR_ORDER = (floor) => (floor === 'FL' ? 0 : parseInt(floor, 10) || 99);
const floorText = (floor) => (floor === 'FL' ? '플로어' : `${parseInt(floor, 10)}층`);

/** 구역의 테두리: 맨 앞 열 → 열마다 오른쪽 끝 → 맨 뒤 열(거꾸로) → 열마다 왼쪽 끝 */
function zoneOutline(rows) {
  const ordered = [...rows.entries()].sort((p, q) => p[0] - q[0]).map(([, seats]) => {
    const num = (seat) => parseSeatCode(seat.seatCode).number ?? 0;
    return [...seats].sort((p, q) => num(p) - num(q));
  });
  if (!ordered.length) return [];
  const front = ordered[0];
  const back = ordered[ordered.length - 1];
  const right = ordered.slice(1, -1).map((row) => row[row.length - 1]);
  const left = ordered.slice(1, -1).map((row) => row[0]).reverse();
  const ring = ordered.length === 1 ? front : [...front, ...right, ...[...back].reverse(), ...left];
  return ring.map((seat) => `${(seat.x * PLAN_W).toFixed(1)},${(seat.y * PLAN_H).toFixed(1)}`);
}

/** 층 목록(아래층부터). 위층이 아래층 위에 겹쳐 있는 경기장이 많아서 한 번에 한 층씩 고른다 */
const floors = computed(() => {
  const found = new Map();
  for (const zone of zones.value) {
    const f = found.get(zone.floor) ?? { floor: zone.floor, text: floorText(zone.floor), free: 0 };
    f.free += zone.free;
    found.set(zone.floor, f);
  }
  return [...found.values()].sort((p, q) => FLOOR_ORDER(p.floor) - FLOOR_ORDER(q.floor));
});
const shownFloor = computed(() => activeFloor.value ?? floors.value[0]?.floor ?? null);

const planZones = computed(() => {
  if (!zoned.value) return [];
  return zones.value.map((zone) => ({
    key: zone.key,
    floor: zone.floor,
    active: zone.floor === shownFloor.value,
    points: zoneOutline(zone.rows).join(' '),
    cx: zone.x * PLAN_W,
    cy: zone.y * PLAN_H,
    name: `${zone.section}구역`,
    sub: zone.free ? `${zone.free.toLocaleString('ko-KR')}석` : '매진',
    label: `${zone.text}, ${zone.free ? `남은 자리 ${zone.free.toLocaleString('ko-KR')}석` : '남은 자리 없음'}${zone.picked ? `, 고른 자리 ${zone.picked}석` : ''}${zone.ai && !zone.picked ? ', AI 추천 자리 있음' : ''}`,
    state: zone.picked ? 'picked' : zone.ai ? 'ai' : zone.free ? 'free' : 'empty',
  }))
    // 고르는 층을 맨 위에 그린다(다른 층은 흐린 테두리만)
    .sort((p, q) => Number(p.active) - Number(q.active));
});
const planShapes = computed(() =>
  props.shapes.map((shape, index) => ({
    key: index,
    material: shape.material,
    open: shape.open,
    points: shape.points.map((p) => `${(p.x * PLAN_W).toFixed(1)},${(p.y * PLAN_H).toFixed(1)}`).join(' '),
  })),
);
const planFocus = computed(() => (props.focus ? { x: props.focus.x * PLAN_W, y: props.focus.y * PLAN_H, label: props.focus.label } : null));
function openZone(zone) {
  if (zone.active) activeZone.value = zone.key;
}

/** 지금 그릴 좌석과 판의 가로세로 비. 구역을 골랐으면 그 구역만 판에 가득 차게 다시 놓는다 */
const view = computed(() => {
  if (!zoned.value) return { seats: props.layout, aspect: PLANE_ASPECT, toward: null };
  if (!activeZone.value) return { seats: [], aspect: PLANE_ASPECT, toward: null };
  const seats = props.layout.filter((seat) => zoneKey(seat.seatCode) === activeZone.value);
  // 실제 거리 비율로 되돌린 뒤(가로는 판 비율만큼 늘어나 있다) 구역의 테두리에 맞춘다
  const pts = seats.map((seat) => ({ seat, x: seat.x * PLANE_ASPECT, y: seat.y }));
  const minX = Math.min(...pts.map((p) => p.x)), maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y)), maxY = Math.max(...pts.map((p) => p.y));
  const w = maxX - minX || 1e-6, h = maxY - minY || 1e-6;
  const aspect = Math.min(6, Math.max(0.6, w / h));
  const pad = 0.05;
  const scale = Math.min((aspect * (1 - 2 * pad)) / w, (1 - 2 * pad) / h);
  const ox = (aspect - w * scale) / 2, oy = (1 - h * scale) / 2;
  const zone = zones.value.find((z) => z.key === activeZone.value);
  let toward = null;
  if (props.focus && zone) {
    const dx = (props.focus.x - zone.x) * PLANE_ASPECT, dy = props.focus.y - zone.y;
    toward = { deg: (Math.atan2(dx, -dy) * 180) / Math.PI, label: props.focus.label };
  }
  return {
    seats: pts.map(({ seat, x, y }) => ({ ...seat, x: (ox + (x - minX) * scale) / aspect, y: oy + (y - minY) * scale })),
    aspect,
    toward,
  };
});

const items = computed(() => {
  const picked = new Set(props.pickedCodes);
  const recommended = new Set(props.recommendedCodes);
  const locked = new Set(props.lockedCodes);
  return view.value.seats.map((seat) => {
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

// 이웃 좌석 간격(중앙값): 판 너비에 대한 비율. 좌석 크기와 판의 최소 너비를 여기서 정한다.
const pitch = computed(() => {
  const aspect = view.value.aspect;
  const rows = new Map();
  for (const seat of view.value.seats) {
    const { floor, section, row, number, wheelchair } = parseSeatCode(seat.seatCode);
    if (wheelchair) continue;
    const key = `${floor}-${section}-${row}`;
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push({ number, x: seat.x * aspect, y: seat.y });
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
  return gaps[Math.floor(gaps.length / 2)] / aspect;
});
// 좌석 크기는 간격의 80%. 판 너비에 대한 비율이라 판이 커지고 작아져도 겹치지 않는다.
const planeStyle = computed(() => ({
  aspectRatio: String(view.value.aspect),
  ...(pitch.value ? { '--seat-size': `${(pitch.value * 0.8 * 100).toFixed(3)}%` } : {}),
}));
// 좌석이 너무 작아지는 곳(큰 체육관, 긴 스탠드)은 판을 넓히고 옆으로 밀어 본다
const mapStyle = computed(() => {
  if (!pitch.value) return null;
  const need = Math.ceil(MIN_PITCH[props.size === 'sm' ? 'sm' : 'md'] / pitch.value);
  return need > 780 ? { minWidth: `${Math.min(need, 6000)}px` } : null;
});

// 구역 이름은 그 구역 좌석들의 가운데 위에 둔다(전체를 한 번에 그릴 때만).
const sectionLabels = computed(() => {
  if (zoned.value) return [];
  return zones.value.map((g) => ({
    key: g.key,
    text: g.text,
    style: { left: `${((g.minX + g.maxX) / 2) * 100}%`, top: `${g.minY * 100}%` },
  }));
});
const activeZoneInfo = computed(() => zones.value.find((z) => z.key === activeZone.value) ?? null);
const focusStyle = computed(() => (props.focus ? { left: `${props.focus.x * 100}%`, top: `${props.focus.y * 100}%` } : null));
</script>

<template>
  <div class="scroll">
    <div v-if="zoned && activeZone" class="zonebar">
      <button type="button" class="back" @click="activeZone = null">
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
        구역 다시 고르기
      </button>
      <strong>{{ activeZoneInfo?.text }}</strong>
      <span class="zonebar-sub">남은 자리 {{ activeZoneInfo?.free.toLocaleString('ko-KR') }}석</span>
      <span v-if="view.toward" class="toward">
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" :style="{ transform: `rotate(${view.toward.deg}deg)` }"><path d="M8 13V3M4 7l4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
        {{ view.toward.label }} 쪽
      </span>
    </div>
    <div v-else-if="zoned" class="zonebar">
      <span class="zonehint">평면도에서 구역을 눌러 주세요.</span>
      <div v-if="floors.length > 1" class="floors" role="tablist" aria-label="층">
        <button
          v-for="f in floors"
          :key="f.floor"
          type="button"
          role="tab"
          class="floor"
          :class="{ 'floor--on': f.floor === shownFloor }"
          :aria-selected="f.floor === shownFloor"
          @click="activeFloor = f.floor"
        >
          {{ f.text }}
        </button>
      </div>
    </div>

    <div class="map" :class="`map--${size}`" :style="mapStyle">
      <div v-if="!focus" class="stage">{{ focusLabel }}</div>
      <div class="plane" :style="planeStyle">
        <template v-if="zoned && !activeZone">
          <svg class="plan" :viewBox="`0 0 ${PLAN_W} ${PLAN_H}`" role="group" aria-label="구역 평면도">
            <template v-for="shape in planShapes" :key="shape.key">
              <polyline v-if="shape.open" class="field" :class="`field--${shape.material}`" :points="shape.points" />
              <polygon v-else class="field" :class="`field--${shape.material}`" :points="shape.points" />
            </template>
            <text v-if="planFocus" class="plan-focus" :x="planFocus.x" :y="planFocus.y">{{ planFocus.label }}</text>
            <g
              v-for="zone in planZones"
              :key="zone.key"
              class="pz"
              :class="[`pz--${zone.state}`, { 'pz--off': !zone.active }]"
              :role="zone.active ? 'button' : null"
              :tabindex="zone.active ? 0 : null"
              :aria-label="zone.active ? zone.label : null"
              :aria-hidden="zone.active ? null : 'true'"
              @click="openZone(zone)"
              @keydown.enter.prevent="openZone(zone)"
              @keydown.space.prevent="openZone(zone)"
            >
              <title v-if="zone.active">{{ zone.label }}</title>
              <polygon :points="zone.points" />
              <template v-if="zone.active">
                <text class="pz-name" :x="zone.cx" :y="zone.cy - 4">{{ zone.name }}</text>
                <text class="pz-sub" :x="zone.cx" :y="zone.cy + 22">{{ zone.sub }}</text>
              </template>
            </g>
          </svg>
        </template>
        <template v-else>
          <span v-if="focus && !zoned" class="focus" :style="focusStyle">{{ focus.label }}</span>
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
  border-radius: 4px 4px 20px 20px;
  border: 1px solid var(--color-primary);
  background: var(--color-accent-bg);
  color: var(--color-accent);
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
  aspect-ratio: 4 / 3;   /* 구역 하나만 볼 때는 그 구역 모양에 맞춰 바뀐다 */
}
.section {
  position: absolute;
  transform: translate(-50%, -26px);
  font-size: 12px;
  font-weight: 700;
  color: var(--color-text-sub);
  white-space: nowrap;
}
.focus {
  position: absolute;
  transform: translate(-50%, -50%);
  padding: 8px 18px;
  border-radius: 6px;
  background: var(--color-primary);
  color: var(--color-on-primary);
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.2em;
  white-space: nowrap;
}
.zonehint {
  font-size: 13px;
  color: var(--color-text-sub);
}
.zonebar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin: 0 12px 14px;
  font-size: 14px;
}
.zonebar-sub { color: var(--color-text-sub); font-size: 13px; }
.back {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-card);
  font-size: 13px;
  cursor: pointer;
}
.toward {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  font-size: 13px;
  font-weight: 700;
  color: var(--color-primary);
}
.floors {
  display: inline-flex;
  gap: 6px;
  margin-left: auto;
}
.floor {
  padding: 6px 14px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  background: var(--color-card);
  color: var(--color-text-sub);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.floor--on {
  border-color: var(--color-primary);
  background: var(--color-primary);
  color: var(--color-on-primary);
}
.plan {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
/* 경기장·코트·무대 바탕: 좌석 색과 헷갈리지 않게 낮은 채도로 */
.field { fill: none; stroke: none; }
.field--grass, .field--grassStripe { fill: #3f7a52; opacity: 0.55; }
.field--dirt { fill: #a9805a; opacity: 0.7; }
.field--court { fill: #2f6f8f; opacity: 0.55; }
.field--stage { fill: var(--color-accent-bg, var(--color-soft)); stroke: var(--color-primary); stroke-width: 3; }
.field--screen { stroke: var(--color-primary); stroke-width: 6; }
.plan-focus {
  fill: var(--color-text);
  font-size: 26px;
  font-weight: 700;
  letter-spacing: 0.2em;
  text-anchor: middle;
  dominant-baseline: middle;
  pointer-events: none;
}
.pz { cursor: pointer; outline: none; }
.pz polygon {
  fill: var(--seat-free-bg);
  stroke: var(--seat-free-border);
  stroke-width: 10;          /* 좌석 줄 바깥으로 반 칸쯤 여유를 준다 */
  stroke-linejoin: round;
  paint-order: stroke;
  transition: fill 0.12s;
}
.pz:hover polygon, .pz:focus-visible polygon { stroke: var(--color-primary); fill: var(--color-accent-bg, var(--color-soft)); }
.pz--picked polygon { stroke: var(--color-a); stroke-width: 14; }
.pz--ai polygon { fill: var(--seat-ai-bg); stroke: var(--seat-ai-border); }
.pz--empty polygon { fill: var(--seat-sold); stroke: var(--seat-sold); }
.pz--off { cursor: default; pointer-events: none; }
.pz--off polygon { fill: none; stroke: var(--color-border); stroke-width: 3; stroke-dasharray: 10 8; }
.pz-name, .pz-sub {
  text-anchor: middle;
  pointer-events: none;
  paint-order: stroke;
  stroke: var(--seat-free-bg);
  stroke-width: 6;
  stroke-linejoin: round;
}
.pz-name { fill: var(--color-text); font-size: 26px; font-weight: 800; }
.pz-sub { fill: var(--color-text-sub); font-size: 20px; font-weight: 500; }
.pz--empty .pz-name, .pz--empty .pz-sub { stroke: var(--seat-sold); }
.pz--ai .pz-name, .pz--ai .pz-sub { stroke: var(--seat-ai-bg); }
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
