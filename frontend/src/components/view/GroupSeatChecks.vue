<script setup>
import { ref } from 'vue';

const props = defineProps({
  /** [{ seatCode, short, priceText }] */
  seats: { type: Array, required: true },
});
/** 시야를 볼 좌석 코드 (최대 둘, 최소 하나) */
const checked = defineModel({ type: Array, required: true });

const MAX = 2;
const limitHit = ref(false);

function toggle(code) {
  const isOn = checked.value.includes(code);
  if (isOn) {
    // 마지막 하나는 체크를 풀 수 없다.
    if (checked.value.length > 1) {
      checked.value = checked.value.filter((c) => c !== code);
      limitHit.value = false;
    }
    return;
  }
  if (checked.value.length >= MAX) {
    limitHit.value = true;
    return;
  }
  // 좌석 순서를 유지한다.
  checked.value = props.seats.map((s) => s.seatCode).filter((c) => c === code || checked.value.includes(c));
  limitHit.value = false;
}

const isLocked = (code) => limitHit.value && checked.value.length >= MAX && !checked.value.includes(code);
</script>

<template>
  <div class="group">
    <div class="checks" role="group" aria-label="시야를 볼 자리">
      <label
        v-for="seat in seats"
        :key="seat.seatCode"
        class="check"
        :class="{ 'is-on': checked.includes(seat.seatCode), 'is-locked': isLocked(seat.seatCode) }"
      >
        <input
          type="checkbox"
          :checked="checked.includes(seat.seatCode)"
          :disabled="isLocked(seat.seatCode)"
          @click.prevent="toggle(seat.seatCode)"
        />
        <span class="text">
          <span class="short">{{ seat.short }}</span>
          <span class="price">{{ seat.priceText }}</span>
        </span>
      </label>
    </div>
    <p v-if="limitHit" class="notice" role="status">두 자리까지 볼 수 있어요. 체크한 자리 하나를 풀면 다른 자리를 볼 수 있어요.</p>
  </div>
</template>

<style scoped>
.group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.checks {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
.check {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-height: 48px;
  padding: 0 16px 0 12px;
  border-radius: var(--radius-button);
  cursor: pointer;
  background: var(--color-soft);
  border: 2px solid var(--color-disabled);
}
.check.is-on {
  background: var(--color-card);
  border-color: var(--color-primary);
}
.check.is-locked {
  color: var(--color-text-sub);
  cursor: not-allowed;
}
.check input {
  width: 18px;
  height: 18px;
  accent-color: var(--color-primary);
}
.text {
  display: flex;
  flex-direction: column;
  line-height: 1.3;
}
.short { font-weight: 700; font-size: 14px; }
.price { font-size: 12px; }
.notice { align-self: flex-start; padding: 8px 14px; }
</style>
