<script setup>
// 객석(배치도·3D)을 그리기 전의 상태: 그리는 중, 실패, 좌석 생성기 없음.
defineProps({
  loading: { type: Boolean, default: false },
  error: { type: Object, default: null },
});
</script>

<template>
  <p v-if="loading" class="state" role="status">객석을 그리는 중이에요</p>
  <p v-else-if="error" class="state">객석 정보를 불러오지 못했어요. 새로 고침해 주세요.</p>
  <p v-else class="state">
    좌석 배치도를 그릴 수 없어요. 좌석 생성기(seatview-generator의 src)가 아직 이 저장소의
    <code>frontend/src/seatview/</code>에 없어요.
  </p>
</template>

<style scoped>
.state {
  margin: 0;
  padding: 56px 24px;
  text-align: center;
  color: var(--color-text-sub);
}
</style>
