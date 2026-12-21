<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { formatClock, toDate } from '@/utils/format';

const props = defineProps({
  /** 서버가 준 선점 만료 시각. 화면에서 5분을 직접 세지 않는다. */
  heldUntil: { type: String, required: true },
});
const emit = defineEmits(['expire']);

const now = ref(Date.now());
let timer = null;

const secondsLeft = computed(() => Math.max(0, Math.ceil((toDate(props.heldUntil).getTime() - now.value) / 1000)));

watch(
  secondsLeft,
  (left) => {
    if (left === 0) {
      clearInterval(timer);
      emit('expire');
    }
  },
  { immediate: true },
);

onMounted(() => {
  timer = setInterval(() => {
    now.value = Date.now();
  }, 500);
});
onBeforeUnmount(() => clearInterval(timer));
</script>

<template>
  <span class="clock" role="timer" aria-live="off" :aria-label="`남은 시간 ${formatClock(secondsLeft)}`">{{ formatClock(secondsLeft) }}</span>
</template>

<style scoped>
.clock {
  font-size: 28px;
  font-weight: 800;
  letter-spacing: 0.02em;
  font-variant-numeric: tabular-nums;
}
</style>
