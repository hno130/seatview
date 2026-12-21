<script setup>
import { computed } from 'vue';
import { compareSummary, metricItems, sizeRatioText } from '@/utils/metrics';

const props = defineProps({
  a: { type: Object, default: null },
  b: { type: Object, default: null },
  nameA: { type: String, required: true },
  nameB: { type: String, required: true },
  /** A·B 색으로 머리글을 칠할지 (묶음에서는 칠하지 않는다) */
  colored: { type: Boolean, default: true },
});

const rows = computed(() => {
  const itemsA = metricItems(props.a);
  const itemsB = metricItems(props.b);
  const rowsOut = itemsA.map((item, i) => ({ key: item.key, label: item.label, a: item.value, b: itemsB[i].value }));
  rowsOut.splice(1, 0, { key: 'size', label: '배우 크기', a: '기준', b: sizeRatioText(props.a, props.b, props.nameA) });
  return rowsOut;
});
const summary = computed(() => compareSummary(props.a, props.b, props.nameA, props.nameB));
</script>

<template>
  <div class="compare">
    <div class="table-card">
      <table>
        <thead>
          <tr>
            <th scope="col">항목</th>
            <th scope="col" class="col" :class="{ 'col--a': colored }">{{ nameA }}</th>
            <th scope="col" class="col" :class="{ 'col--b': colored }">{{ nameB }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.key">
            <th scope="row">{{ row.label }}</th>
            <td>{{ row.a }}</td>
            <td>{{ row.b }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-if="summary.length" class="summary">
      <h2>한눈에 보면</h2>
      <ul>
        <li v-for="line in summary" :key="line">{{ line }}</li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.compare {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  align-items: flex-start;
}
.table-card {
  flex: 1 1 520px;
  min-width: 0;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  overflow-x: auto;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
}
thead th {
  padding: 10px 16px;
  text-align: left;
  font-weight: 500;
  color: var(--color-text-sub);
  border-bottom: 1px solid var(--color-border);
}
thead th.col { font-weight: 700; color: var(--color-text); }
thead th.col--a { color: var(--color-a-text); }
thead th.col--b { color: var(--color-b-text); }
tbody th,
tbody td {
  padding: 8px 16px;
  text-align: left;
  border-bottom: 1px solid var(--color-divider);
}
tbody th { font-weight: 400; color: var(--color-text-sub); }
.summary {
  flex: 1 1 340px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.summary h2 { margin: 0; font-size: 16px; font-weight: 700; }
.summary ul {
  margin: 0;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 14px;
}
</style>
