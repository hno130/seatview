<script setup>
import { ref, watch } from 'vue';

const props = defineProps({
  title: { type: String, required: true },
  posterUrl: { type: String, default: null },
  /** 색 블록 색 0~2 */
  tone: { type: Number, default: 0 },
  large: { type: Boolean, default: false },
});
const imageFailed = ref(false);
watch(() => props.posterUrl, () => { imageFailed.value = false; });
</script>

<template>
  <div class="poster" :class="[`poster--tone${tone}`, { 'poster--large': large }]">
    <img v-if="posterUrl && !imageFailed" :src="posterUrl" :alt="`${title} 포스터`" @error="imageFailed = true" />
    <div v-else class="fallback" aria-hidden="true">
      <span v-if="!$slots.default" class="poster-title">{{ title }}</span>
    </div>
    <div v-if="$slots.default" class="caption" :class="{ 'caption--image': posterUrl && !imageFailed }">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.poster {
  position: relative;
  aspect-ratio: 16 / 9;
  background: var(--color-soft);
  overflow: hidden;
}
.poster--large {
  height: 440px;
  aspect-ratio: auto;
  border-radius: var(--radius-card);
}
.poster img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.fallback {
  display: flex;
  align-items: end;
  height: 100%;
  padding: 20px;
  background: linear-gradient(0deg, rgb(12 6 9 / 0.83), transparent 72%),
    radial-gradient(ellipse at 72% -12%, #df637b, transparent 68%),
    repeating-linear-gradient(100deg, #381019 0, #7d263d 10%, #2a0d17 20%);
}
.poster--tone1 .fallback {
  background: linear-gradient(0deg, #150d12, transparent 86%),
    radial-gradient(ellipse at 76% 0%, #a16b4b, transparent 68%),
    repeating-radial-gradient(ellipse at 85% 0%, #45252b 0 8px, #542c33 9px 17px);
}
.poster--tone2 .fallback {
  background: linear-gradient(24deg, #160d19 16%, transparent 90%),
    repeating-linear-gradient(116deg, #42263c 0 19%, #663d58 20%, #261828 36%);
}
.caption {
  position: absolute;
  inset: auto 0 0;
  padding: 20px;
  color: #fff;
}
.caption--image {
  padding-top: 40px;
  background: linear-gradient(transparent, rgb(0 0 0 / 0.9));
}
.poster-title {
  color: #ffffff;
  max-width: 17ch;
  font-size: clamp(20px, 2.1vw, 31px);
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.25;
}
.poster--large .fallback { padding: 28px; }
.poster--large .poster-title {
  font-size: 34px;
  line-height: 1.2;
}
</style>
