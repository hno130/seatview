<script setup>
import { reactive } from 'vue';

// AI가 응답하지 못할 때 쓰는 "조건 직접 고르기" 폼.
const emit = defineEmits(['submit']);

const form = reactive({ heightCm: null, budgetMax: null, distance: 'any', aisle: false, center: false });

function submit() {
  emit('submit', { ...form });
}
</script>

<template>
  <form class="form" @submit.prevent="submit">
    <div class="cell">
      <label for="fb-height">키 (cm)</label>
      <input id="fb-height" v-model.number="form.heightCm" type="number" min="120" max="220" placeholder="170" />
    </div>
    <div class="cell">
      <label for="fb-price">최대 가격 (원)</label>
      <input id="fb-price" v-model.number="form.budgetMax" type="number" min="0" step="1000" placeholder="100000" />
    </div>
    <div class="cell cell--full">
      <label for="fb-distance">거리 선호</label>
      <select id="fb-distance" v-model="form.distance">
        <option value="any">상관없음</option>
        <option value="close">배우 표정을 가까이</option>
        <option value="whole">무대 전체 구도</option>
      </select>
    </div>
    <label class="check"><input v-model="form.aisle" type="checkbox" />통로 쪽</label>
    <label class="check"><input v-model="form.center" type="checkbox" />정면 선호</label>
    <button type="submit" class="find">이 조건으로 찾기</button>
  </form>
</template>

<style scoped>
.form {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  padding: 14px;
  background: var(--color-card);
  border: 1px solid var(--color-border-nav);
  border-radius: var(--radius-card-sm);
  font-size: 13px;
}
.cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.cell--full { grid-column: 1 / -1; }
.cell label { font-weight: 500; }
.cell input,
.cell select {
  height: 44px;
  width: 100%;
  padding: 0 10px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-input);
  background: var(--color-card);
}
.check {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  cursor: pointer;
}
.check input {
  width: 18px;
  height: 18px;
  accent-color: var(--color-primary);
}
.find {
  grid-column: 1 / -1;
  min-height: 44px;
  border: 0;
  border-radius: var(--radius-input);
  background: var(--color-primary);
  color: var(--color-on-primary);
  font-weight: 700;
  cursor: pointer;
}
</style>
