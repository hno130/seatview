<script setup>
// 포스터. 이미지가 없으면 목업처럼 색 블록 위에 제목을 쓴다.
defineProps({
  title: { type: String, required: true },
  posterUrl: { type: String, default: null },
  /** 색 블록 색 0~2 */
  tone: { type: Number, default: 0 },
  large: { type: Boolean, default: false },
});
</script>

<template>
  <div class="poster" :class="[`poster--tone${tone}`, { 'poster--large': large }]">
    <img v-if="posterUrl" :src="posterUrl" :alt="`${title} 포스터`" />
    <span v-else class="poster-title">{{ title }}</span>
  </div>
</template>

<style scoped>
.poster {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  height: 240px;
  padding: 24px;
  overflow: hidden;
}
.poster--large {
  height: 440px;
  padding: 28px;
  border-radius: var(--radius-card);
}
.poster--tone0 { background: #1d2433; }
.poster--tone1 { background: #3a2f45; }
.poster--tone2 { background: #24403c; }
.poster img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.poster-title {
  color: #ffffff;
  font-size: 26px;
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.25;
}
.poster--large .poster-title {
  font-size: 34px;
  line-height: 1.2;
}
</style>
