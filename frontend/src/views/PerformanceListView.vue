<script setup>
import { onMounted, ref } from 'vue';
import { fetchPerformances } from '@/api/performances';
import { useToastStore } from '@/stores/toast';
import PerformanceCard from '@/components/common/PerformanceCard.vue';
import VvsMascot from '@/components/common/VvsMascot.vue';
import MascotPortrait from '@/components/common/MascotPortrait.vue';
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

// VVS 마스코트 세 친구. 이름이 곧 서비스가 하는 일이다
const CREW = [
  { name: '뷰', character: 'view', text: '좌석 시야 비교' },
  { name: '베뉴', character: 'venue', text: '공연장 안내' },
  { name: '시트', character: 'seat', text: '좌석 선택과 예매' },
];
</script>

<template>
  <main>
    <section class="hero" aria-labelledby="hero-title">
      <img class="hero-image" :src="theatreImage" alt="" fetchpriority="high" />
      <div class="hero-content">
        <div class="hero-copy">
          <h1 id="hero-title">무대가 보이는 자리,<br />앉기 전에 확인하세요</h1>
          <p>두 좌석에서 보이는 무대를 3D로 비교하고<br class="desktop-break" /> 마음에 드는 자리를 예매하세요.</p>
          <BaseButton @click="showCatalog">공연 둘러보기 <span aria-hidden="true">↓</span></BaseButton>
        </div>
        <div class="hero-art">
          <VvsMascot :width="480" :panel="false" alt="" />
        </div>
      </div>
    </section>

    <section class="crew" aria-labelledby="crew-title">
      <h2 id="crew-title" class="crew-title">VVS 세 친구가 도와줘요</h2>
      <ul class="crew-list">
        <li v-for="member in CREW" :key="member.character" class="crew-card">
          <MascotPortrait :character="member.character" />
          <div>
            <strong>{{ member.name }}</strong>
            <p>{{ member.text }}</p>
          </div>
        </li>
      </ul>
    </section>

    <section class="catalog" aria-labelledby="catalog-title">
      <h2 id="catalog-title" ref="catalogHeading" tabindex="-1" class="section-title">공연 목록</h2>
      <div v-if="loading" class="grid" aria-busy="true" aria-label="공연을 불러오는 중이에요">
        <div v-for="n in 3" :key="n" class="skeleton card-skeleton" />
      </div>
      <div v-else-if="failed" class="empty">
        <VvsMascot state="fail" :width="240" alt="" />
        <p>공연을 불러오지 못했어요.</p>
        <BaseButton variant="secondary" size="sm" @click="load">다시 시도</BaseButton>
      </div>
      <div v-else-if="!performances.length" class="empty">
        <VvsMascot state="empty" :width="240" alt="" />
        <p class="empty-last">등록된 공연이 없어요.</p>
      </div>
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
.crew,
.catalog {
  width: 100%;
  max-width: var(--content-width);
  margin-inline: auto;
  padding-inline: var(--gutter);
}
.hero-content {
  display: grid;
  grid-template-columns: minmax(0, 1.24fr) minmax(0, 1fr);
  align-items: center;
  gap: clamp(16px, 4vw, 56px);
  padding-block: 56px;
}
.hero-art {
  position: relative;
  display: grid;
  place-items: center;
  isolation: isolate;
}
.hero-art::before {
  position: absolute;
  z-index: -1;
  inset: -20% -6%;
  content: '';
  background: radial-gradient(ellipse at 50% 64%, rgb(242 181 152 / 0.48), rgb(127 29 47 / 0.36) 37%, transparent 70%);
}
.hero-art .mascot { filter: drop-shadow(0 12px 16px rgb(0 0 0 / 0.68)); }
.hero h1 {
  margin: 0;
  font-size: clamp(30px, 4.55vw, 65px);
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
.empty p { margin: 16px 0; }
.empty .empty-last { margin-bottom: 0; }
.crew { padding-top: 26px; }
.crew-title {
  margin: 0 0 12px;
  font-size: 15px;
  font-weight: 700;
  color: var(--color-text-sub);
}
.crew-list {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.crew-card {
  --mascot-size: 60px;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 16px;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
}
.crew-card strong { font-size: 17px; font-weight: 800; }
.crew-card p { word-break: keep-all; margin: 2px 0 0; font-size: 13px; line-height: 1.5; color: var(--color-text-sub); }
@media (max-width: 880px) {
  .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .crew-card { --mascot-size: 48px; gap: 10px; padding: 12px; }
}
@media (max-width: 640px) {
  .hero { min-height: 0; }
  .hero-image { object-position: 66% center; }
  .hero::after { background: linear-gradient(0deg, #0d090b 3%, rgb(13 9 11 / 0.84) 40%, transparent 95%); }
  .hero-content { grid-template-columns: minmax(0, 1fr); gap: 6px; padding-block: 22px 32px; }
  .hero-art { grid-row: 1; width: min(72%, 260px); justify-self: center; }
  .hero h1 { font-size: clamp(28px, 7.8vw, 44px); }
  .hero p { margin: 14px 0 22px; max-width: 32ch; }
  .desktop-break { display: none; }
  .catalog { padding-top: 28px; }
  .crew-list { gap: 8px; }
  .crew-card { flex-direction: column; text-align: center; padding: 10px 4px; gap: 6px; }
  .crew-card strong { font-size: 15px; }
  .crew-card p { font-size: 11px; }
}
@media (max-width: 520px) {
  .grid { grid-template-columns: minmax(0, 1fr); }
}
</style>
