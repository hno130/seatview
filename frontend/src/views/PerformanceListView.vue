<script setup>
import { onMounted, ref } from 'vue';
import { fetchPerformances } from '@/api/performances';
import { useToastStore } from '@/stores/toast';
import PerformanceCard from '@/components/common/PerformanceCard.vue';

const toast = useToastStore();
const performances = ref([]);
const loading = ref(true);
const failed = ref(false);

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
  <main class="page list">
    <div class="intro">
      <h1>자리를 먼저 보고 예매하세요</h1>
      <p>두 자리를 골라 무대가 어떻게 보이는지 3D로 나란히 비교한 다음, 마음에 드는 자리를 바로 예매해요.</p>
    </div>

    <h2 class="section-title">예매할 수 있는 공연</h2>

    <div v-if="loading" class="grid" aria-busy="true" aria-label="공연을 불러오는 중이에요">
      <div v-for="n in 3" :key="n" class="skeleton card-skeleton" />
    </div>
    <p v-else-if="failed" class="empty">공연을 불러오지 못했어요.</p>
    <p v-else-if="!performances.length" class="empty">예매할 수 있는 공연이 없어요.</p>
    <div v-else class="grid">
      <PerformanceCard v-for="(item, index) in performances" :key="item.performanceId" :performance="item" :tone="index % 3" />
    </div>
  </main>
</template>

<style scoped>
.list {
  max-width: 1120px;
  padding: 48px 40px 64px;
}
.intro {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 32px;
}
.intro h1 {
  margin: 0;
  font-size: 34px;
  font-weight: 800;
  letter-spacing: -0.03em;
}
.intro p {
  margin: 0;
  color: var(--color-text-sub);
  font-size: 16px;
}
.section-title {
  margin: 0 0 16px;
  font-size: 18px;
  font-weight: 700;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 24px;
}
.card-skeleton {
  height: 380px;
}
.empty {
  margin: 0;
  padding: 56px 24px;
  text-align: center;
  color: var(--color-text-sub);
  background: var(--color-card);
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-card);
}
@media (max-width: 640px) {
  .list { padding: 32px 20px 48px; }
  .intro h1 { font-size: 26px; }
}
</style>
