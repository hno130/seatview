<script setup>
// VVS 마스코트(뷰·베뉴·시트). 화면 상황(state)에 맞는 장면 그림을 보여 준다.
import { computed } from 'vue';
import basic from '../../assets/mascot/vvs-basic.svg';
import loading from '../../assets/mascot/vvs-loading.svg';
import success from '../../assets/mascot/vvs-success.svg';
import fail from '../../assets/mascot/vvs-fail.svg';
import expired from '../../assets/mascot/vvs-expired.svg';
import taken from '../../assets/mascot/vvs-taken.svg';
import refund from '../../assets/mascot/vvs-refund.svg';
import empty from '../../assets/mascot/vvs-empty.svg';
import { MASCOT_STATES } from '../../utils/mascotState';

const SCENES = {
  basic: { src: basic, alt: 'VVS 마스코트 뷰, 베뉴, 시트' },
  loading: { src: loading, alt: '결제 승인을 기다리는 마스코트' },
  success: { src: success, alt: '예매 완료에 폴짝 뛰는 마스코트' },
  fail: { src: fail, alt: '결제 실패에 사과하는 마스코트' },
  expired: { src: expired, alt: '선점 시간이 끝나 시무룩한 마스코트' },
  taken: { src: taken, alt: '이미 선택된 좌석에 놀란 마스코트' },
  refund: { src: refund, alt: '환불 완료를 알리는 마스코트' },
  empty: { src: empty, alt: '내역이 없어 두리번거리는 마스코트' },
};

const props = defineProps({
  /** basic | loading | success | fail | expired | taken | refund | empty */
  state: { type: String, default: 'basic', validator: (v) => MASCOT_STATES.includes(v) },
  /** 그림 너비(px). 높이는 비율(532:296)대로 맞춘다 */
  width: { type: Number, default: 320 },
  /** 연한 빨강 배경 판. 흰 배경에서는 무대 조명이 안 보여서 기본으로 켠다 */
  panel: { type: Boolean, default: true },
  /** 대체 텍스트. 옆에 같은 내용의 글이 있으면 ''로 비운다 */
  alt: { type: String, default: null },
});

const scene = computed(() => SCENES[props.state] ?? SCENES.basic);
const height = computed(() => Math.round((props.width * 296) / 532));
</script>

<template>
  <div class="mascot" :class="[`mascot--${state}`, { 'mascot--panel': panel }]">
    <img :src="scene.src" :alt="alt ?? scene.alt" :width="width" :height="height" />
  </div>
</template>

<style scoped>
.mascot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  max-width: 100%;
}
.mascot--panel {
  padding: 12px 16px;
  border-radius: 24px;
  background: #ffedeb;
}
.mascot img {
  display: block;
  max-width: 100%;
  height: auto;
}
.mascot--loading img {
  animation: mascot-bob 1.4s ease-in-out infinite;
}
.mascot--success img {
  animation: mascot-hop 0.6s ease-out;
}
@keyframes mascot-bob {
  0%,
  100% { transform: translateY(0); }
  50% { transform: translateY(-6px); }
}
@keyframes mascot-hop {
  0% { transform: translateY(10px) scale(0.96); }
  60% { transform: translateY(-6px); }
  100% { transform: none; }
}
@media (prefers-reduced-motion: reduce) {
  .mascot img { animation: none; }
}
</style>
