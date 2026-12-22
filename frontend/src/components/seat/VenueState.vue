<script setup>
import VvsMascot from '@/components/common/VvsMascot.vue';

// 객석(배치도·3D)을 그리기 전의 상태: 그리는 중, 실패, 좌석 생성기 없음.
defineProps({
  loading: { type: Boolean, default: false },
  error: { type: Object, default: null },
});
</script>

<template>
  <div class="state" :role="loading ? 'status' : undefined">
    <VvsMascot :state="loading ? 'loading' : error ? 'fail' : 'empty'" :width="164" alt="" />
    <p v-if="loading">객석을 그리는 중이에요</p>
    <p v-else-if="error">객석 정보를 불러오지 못했어요. 새로 고침해 주세요.</p>
    <p v-else>
      좌석 배치도를 그릴 수 없어요. 좌석 생성기(seatview-generator의 src)가 아직 이 저장소의
      <code>frontend/src/seatview/</code>에 없어요.
    </p>
  </div>
</template>

<style scoped>
.state {
  display: grid;
  justify-items: center;
  gap: 12px;
  padding: 32px 20px;
  text-align: center;
  color: var(--color-text-sub);
}
.state p { margin: 0; }
</style>
