<script setup>
import ConfirmDialog from '@/components/common/ConfirmDialog.vue';
import SeatLegend from '@/components/seat/SeatLegend.vue';
import SeatMap from '@/components/seat/SeatMap.vue';

defineProps({
  layout: { type: Array, required: true },
  focus: { type: Object, default: null },
  shapes: { type: Array, default: () => [] },
  focusLabel: { type: String, default: '무대' },
  statusByCode: { type: Map, required: true },
  /** 지금 보고 있는 A 자리 */
  aCode: { type: String, required: true },
  bCode: { type: String, default: null },
});
const emit = defineEmits(['pick', 'close']);
</script>

<template>
  <ConfirmDialog title="비교할 자리를 골라 주세요" label="비교할 자리 고르기" :max-width="800" @close="emit('close')">
    <template #subtitle>자리를 누르면 바로 두 화면을 나란히 보여 줘요. 빨간색이 지금 보고 있는 A 자리예요.</template>
    <template #head-action>
      <button type="button" class="close" aria-label="닫기" @click="emit('close')">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
      </button>
    </template>
    <SeatMap
      size="sm"
      :layout="layout"
      :focus="focus"
      :shapes="shapes"
      :focus-label="focusLabel"
      :status-by-code="statusByCode"
      :picked-codes="[aCode]"
      :locked-codes="[aCode]"
      :compare-code="bCode"
      picked-label="지금 보고 있는 A 자리"
      @pick="emit('pick', $event)"
    />
    <SeatLegend mode="compare" />
  </ConfirmDialog>
</template>

<style scoped>
.close {
  flex: 0 0 44px;
  width: 44px;
  height: 44px;
  padding: 0;
  cursor: pointer;
  background: var(--color-card);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-input);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
</style>
