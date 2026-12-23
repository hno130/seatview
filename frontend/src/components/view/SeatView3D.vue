<script setup>
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';

const props = defineProps({
  /** loadVenue()의 결과. sceneKit이 없으면 3D를 그릴 수 없다. */
  venue: { type: Object, default: null },
  seatCode: { type: String, required: true },
  /** 시선 각도(도). 눈 위치는 그대로 두고 시선만 돈다. */
  yaw: { type: Number, default: 0 },
  pitch: { type: Number, default: 0 },
  crowd: { type: Boolean, default: false },
  /** 관객을 앉히지 않을 좌석 코드 (비교 중인 자리들) */
  excludeCodes: { type: Array, default: () => [] },
  evidenceGrade: { type: String, default: null },
  /** 시선을 처음으로 돌리는 버튼 글자: '무대 보기' · '스크린 보기' · '그라운드 보기' */
  resetLabel: { type: String, default: '무대 보기' },
  alt: { type: String, required: true },
  showHint: { type: Boolean, default: false },
  height: { type: Number, default: 300 },
});
const emit = defineEmits(['rotate', 'reset']);

const DEG_PER_PX = 0.2;
const KEY_STEP = 5;

const canvas = useTemplateRef('canvas');
const box = useTemplateRef('box');
const failed = ref(false);
const drawing = ref(false);
let seatScene = null;
let observer = null;
let drag = null;

// 크게 보기: 브라우저 전체 화면을 쓰고, 지원하지 않는 기기(아이폰 사파리 등)에서는 창을 가득 채운다.
const full = ref(false);
let nativeFull = false;

function onFullscreenChange() {
  if (!nativeFull) return;
  if (document.fullscreenElement !== box.value) {
    nativeFull = false;
    full.value = false;
  }
}
async function toggleFull() {
  if (full.value) {
    if (nativeFull && document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    nativeFull = false;
    full.value = false;
    return;
  }
  if (box.value?.requestFullscreen) {
    try {
      await box.value.requestFullscreen();
      nativeFull = true;
    } catch {
      nativeFull = false;
    }
  }
  full.value = true;
}

const can3d = () => Boolean(props.venue?.generated && props.venue?.sceneKit);

async function setup() {
  teardown();
  failed.value = false;
  if (!can3d() || !canvas.value) return;
  drawing.value = true;
  try {
    const { createSeatScene } = await import('@/venue/scene3d');
    const current = createSeatScene({ canvas: canvas.value, venue: props.venue, seatCode: props.seatCode });
    seatScene = current;
    seatScene.resize(box.value.clientWidth, box.value.clientHeight);
    seatScene.setAudience(props.crowd, props.excludeCodes);
    seatScene.setLook(props.yaw, props.pitch);
    observer = new ResizeObserver(() => seatScene?.resize(box.value.clientWidth, box.value.clientHeight));
    observer.observe(box.value);
    // 셰이더 준비와 첫 선명한 화면이 끝날 때까지 "그리는 중" 문구를 둔다
    await current.ready;
    if (seatScene !== current) return;
  } catch (error) {
    console.error(error);
    failed.value = true;
    teardown();
  }
  drawing.value = false;
}

function teardown() {
  observer?.disconnect();
  observer = null;
  seatScene?.dispose();
  seatScene = null;
}

onMounted(() => {
  document.addEventListener('fullscreenchange', onFullscreenChange);
  setup();
});
onBeforeUnmount(() => {
  document.removeEventListener('fullscreenchange', onFullscreenChange);
  if (nativeFull && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  teardown();
});
watch(() => [props.venue, props.seatCode], setup);
watch(() => [props.yaw, props.pitch], () => seatScene?.setLook(props.yaw, props.pitch));
watch(() => [props.crowd, props.excludeCodes], () => seatScene?.setAudience(props.crowd, props.excludeCodes), { deep: true });

function onPointerDown(event) {
  drag = { x: event.clientX, y: event.clientY };
  event.currentTarget.setPointerCapture(event.pointerId);
}
function onPointerMove(event) {
  if (!drag) return;
  // 화면을 잡아끄는 느낌: 왼쪽으로 끌면 오른쪽을, 아래로 끌면 위를 본다.
  emit('rotate', { yaw: -(event.clientX - drag.x) * DEG_PER_PX, pitch: (event.clientY - drag.y) * DEG_PER_PX });
  drag = { x: event.clientX, y: event.clientY };
}
function onPointerUp() {
  if (drag) seatScene?.settleNow?.();
  drag = null;
}
function onKeydown(event) {
  const moves = { ArrowLeft: [-KEY_STEP, 0], ArrowRight: [KEY_STEP, 0], ArrowUp: [0, KEY_STEP], ArrowDown: [0, -KEY_STEP] };
  if (event.key === 'Escape' && full.value) {
    event.preventDefault();
    toggleFull();
    return;
  }
  const move = moves[event.key];
  if (!move) return;
  event.preventDefault();
  emit('rotate', { yaw: move[0], pitch: move[1] });
}
</script>

<template>
  <div
    ref="box"
    class="view"
    :class="{ 'is-full': full }"
    role="img"
    tabindex="0"
    :aria-label="alt"
    :style="full ? null : { height: `${height}px` }"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
    @keydown="onKeydown"
  >
    <canvas ref="canvas" class="canvas" />
    <p v-if="drawing" class="message" role="status">객석을 그리는 중이에요</p>
    <p v-else-if="failed" class="message">3D 시야를 그리지 못했어요.</p>
    <p v-else-if="!can3d()" class="message">
      3D 시야를 그릴 수 없어요.<br />좌석 생성기가 아직 저장소에 없어요.
    </p>

    <span v-if="evidenceGrade" class="badge" :class="`badge--${evidenceGrade}`">
      <span class="badge-grade">{{ evidenceGrade }}</span>예상 시야 · 근거 등급 {{ evidenceGrade }}
    </span>
    <button type="button" class="reset" @pointerdown.stop @click="emit('reset')">{{ resetLabel }}</button>
    <button
      v-if="can3d() && !failed"
      type="button"
      class="full"
      :aria-label="full ? '크게 보기 닫기' : '크게 보기'"
      :title="full ? '크게 보기 닫기' : '크게 보기'"
      @pointerdown.stop
      @keydown.stop
      @click="toggleFull"
    >
      <svg v-if="!full" aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M3 7V3h4M11 3h4v4M15 11v4h-4M7 15H3v-4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
      <svg v-else aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M7 3v4H3M15 7h-4V3M11 15v-4h4M3 11h4v4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
    </button>
    <span v-if="showHint" class="hint">드래그해서 둘러보세요</span>
  </div>
</template>

<style scoped>
.view {
  position: relative;
  border-radius: var(--radius-button);
  overflow: hidden;
  background: #24252b;
  cursor: grab;
  touch-action: none;
  user-select: none;
}
.view:active { cursor: grabbing; }
.canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
.message {
  position: absolute;
  inset: 0;
  margin: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 48px 24px 24px;
  text-align: center;
  color: #e6e8ec;
  font-size: 14px;
}
.badge {
  position: absolute;
  left: 10px;
  top: 10px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px 4px 5px;
  border-radius: var(--radius-pill);
  background: var(--color-success-bg);
  color: var(--color-success-text);
  font-size: 12px;
  font-weight: 700;
}
.badge--B { background: var(--color-warn-bg); color: var(--color-warn-text); }
.badge--B .badge-grade { background: var(--color-warn-text); color: var(--color-warn-bg); }
.badge--C { background: var(--color-pill-gray-bg); color: var(--color-danger); }
.badge--C .badge-grade { background: var(--color-danger); color: var(--color-pill-gray-bg); }
.badge-grade {
  width: 18px;
  height: 18px;
  border-radius: var(--radius-pill);
  background: var(--color-success-text);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
}
.reset {
  position: absolute;
  right: 10px;
  top: 8px;
  min-height: 36px;
  padding: 0 12px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  background: var(--color-card);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-input);
}
.view.is-full {
  position: fixed;
  inset: 0;
  z-index: 1000;
  width: 100%;
  height: 100%;
  border-radius: 0;
}
.full {
  position: absolute;
  right: 10px;
  bottom: 10px;
  width: 40px;
  height: 40px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: var(--color-text, #14161f);
  background: var(--color-card);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-input);
}
.hint {
  position: absolute;
  left: 50%;
  bottom: 14px;
  transform: translateX(-50%);
  padding: 6px 14px;
  border-radius: var(--radius-pill);
  background: #000000;
  color: #ffffff;
  font-size: 13px;
  white-space: nowrap;
  pointer-events: none;
}
</style>
