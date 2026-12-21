<script setup>
defineProps({
  /** select: S03, compare: S04 팝업 */
  mode: { type: String, default: 'select' },
});
</script>

<template>
  <div class="legend" :class="`legend--${mode}`">
    <span><i class="box box--free" />고를 수 있음</span>
    <span><i class="box box--sold" />예매됨</span>
    <span><i class="box box--held" />다른 사람이 선택 중</span>
    <template v-if="mode === 'select'">
      <span><i class="box box--a" />고른 자리</span>
      <span><i class="box box--ai" />AI 추천 자리</span>
      <span><i class="box box--wheel" />휠체어석 (고를 수 없음)</span>
    </template>
    <template v-else>
      <span><i class="box box--a" />A 자리</span>
      <span><i class="box box--b" />B 자리</span>
      <span>휠체어석은 이 배치도에서 고를 수 없어요</span>
    </template>
  </div>
</template>

<style scoped>
.legend {
  --box: 14px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
  font-size: 13px;
  color: var(--color-text-sub);
}
.legend--compare {
  --box: 12px;
  font-size: 12px;
  gap: 6px 18px;
}
.legend span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.box {
  width: var(--box);
  height: var(--box);
  border-radius: 3px;
}
.box--free { background: var(--seat-free-bg); border: 1px solid var(--seat-free-border); }
.box--sold { background: var(--seat-sold); }
.box--held { background: var(--seat-held); }
.box--a { background: var(--color-a); }
.box--b { background: var(--color-b); }
.box--ai { background: var(--seat-ai-bg); border: 2px solid var(--seat-ai-border); }
.box--wheel { background: var(--seat-wheel-bg); border: 1px dashed var(--seat-wheel-border); }
</style>
