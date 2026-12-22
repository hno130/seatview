<script setup>
import { onMounted, ref } from 'vue';
import { fetchPerformances } from '@/api/performances';
import { useToastStore } from '@/stores/toast';
import PerformanceCard from '@/components/common/PerformanceCard.vue';
import BaseButton from '@/components/common/BaseButton.vue';
import theatreImage from '@/assets/theatre.webp';

const toast = useToastStore();
const performances = ref([]);
const loading = ref(true);
const failed = ref(false);
const catalogHeading = ref(null);

function showCatalog() {
  catalogHeading.value?.focus({ preventScroll: true });
  catalogHeading.value?.scrollIntoView({ block: 'start' });
}

async function load() {
  loading.value = true;
  failed.value = false;
  try {
    performances.value = await fetchPerformances();
  } catch (error) {
    failed.value = true;
    toast.show(error.message, { action: { label: '다시 시도', handler: load } });
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <main>
    <section class="hero" aria-labelledby="hero-title">
      <img class="hero-image" :src="theatreImage" alt="" fetchpriority="high" />
      <div class="hero-content">
        <h1 id="hero-title">무대가 보이는 자리,<br />앉기 전에 확인하세요</h1>
        <p>두 좌석에서 보이는 무대를 3D로 비교하고<br class="desktop-break" /> 마음에 드는 자리를 예매하세요.</p>
        <BaseButton @click="showCatalog">공연 둘러보기 <span aria-hidden="true">↓</span></BaseButton>
      </div>
    </section>

    <section class="catalog" aria-labelledby="catalog-title">
      <h2 id="catalog-title" ref="catalogHeading" tabindex="-1" class="section-title">공연 목록</h2>
      <div v-if="loading" class="grid" aria-busy="true" aria-label="공연을 불러오는 중이에요">
        <div v-for="n in 3" :key="n" class="skeleton card-skeleton" />
      </div>
      <div v-else-if="failed" class="empty">
        <p>공연을 불러오지 못했어요.</p>
        <BaseButton variant="secondary" size="sm" @click="load">다시 시도</BaseButton>
      </div>
      <p v-else-if="!performances.length" class="empty">등록된 공연이 없어요.</p>
      <div v-else class="grid">
        <PerformanceCard v-for="(item, index) in performances" :key="item.performanceId" :performance="item" :tone="index % 3" />
      </div>
    </section>
  </main>
</template>

<style scoped>
.hero {
  position: relative;
  isolation: isolate;
  display: grid;
  align-items: center;
  min-height: clamp(430px, 40vw, 580px);
  overflow: hidden;
  border-bottom: 1px solid var(--color-border);
  background: var(--color-card);
}
.hero-image,
.hero::after {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.hero-image {
  z-index: -2;
  object-fit: cover;
  object-position: center 58%;
}
.hero::after {
  content: '';
  z-index: -1;
  background: linear-gradient(90deg, rgb(10 7 8 / 0.9), rgb(10 7 8 / 0.54) 44%, transparent 74%),
    linear-gradient(0deg, rgb(10 7 8 / 0.6), transparent 40%);
}
.hero-content,
.catalog {
  width: 100%;
  max-width: var(--content-width);
  margin-inline: auto;
  padding-inline: var(--gutter);
}
.hero-content { padding-block: 56px; }
.hero h1 {
  margin: 0;
  font-size: clamp(36px, 5vw, 68px);
  font-weight: 800;
  letter-spacing: -0.065em;
  line-height: 1.16;
}
.hero p {
  margin: 22px 0 30px;
  color: var(--color-text-sub);
  font-size: clamp(15px, 1.4vw, 18px);
  line-height: 1.7;
}
.catalog { padding-block: 36px 96px; }
.section-title {
  margin: 0 0 22px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--color-border);
  font-size: clamp(23px, 3vw, 30px);
  font-weight: 800;
  letter-spacing: -0.04em;
  scroll-margin-top: 20px;
}
.grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
}
.card-skeleton { height: 328px; }
.empty {
  margin: 0;
  padding: 56px 24px;
  text-align: center;
  color: var(--color-text-sub);
  background: var(--color-card);
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-card);
}
.empty p { margin: 0 0 16px; }
@media (max-width: 880px) {
  .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 640px) {
  .hero { min-height: 460px; align-items: end; }
  .hero-image { object-position: 66% center; }
  .hero::after { background: linear-gradient(0deg, #0d090b 3%, rgb(13 9 11 / 0.84) 40%, transparent 95%); }
  .hero-content { padding-block: 56px 32px; }
  .hero h1 { font-size: clamp(28px, 7.8vw, 44px); }
  .hero p { margin: 14px 0 22px; max-width: 32ch; }
  .desktop-break { display: none; }
  .catalog { padding-top: 28px; }
}
@media (max-width: 520px) {
  .grid { grid-template-columns: minmax(0, 1fr); }
}
</style>
