<script setup>
import { computed } from 'vue';
import { metricItems } from '@/utils/metrics';

const props = defineProps({
  /** 비교 API의 좌석 한 개. 아직 못 받았으면 null */
  metrics: { type: Object, default: null },
});
const items = computed(() => metricItems(props.metrics));
</script>

<template>
  <dl class="stats">
    <div v-for="item in items" :key="item.key" class="stat">
      <dt>{{ item.label }}</dt>
      <dd>{{ item.value }}</dd>
    </div>
  </dl>
</template>

<style scoped>
.stats {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 8px;
}
.stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 12px;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-input);
}
dt { font-size: 12px; color: var(--color-text-sub); }
dd { margin: 0; font-weight: 700; }
</style>
