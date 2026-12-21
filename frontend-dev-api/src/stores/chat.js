import { ref, shallowRef } from 'vue';
import { defineStore } from 'pinia';

/**
 * AI 좌석 추천 팝업. 어느 화면에서 열었는지에 따라 다르게 동작하므로,
 * 화면이 자기 상황(context)을 등록한다.
 * context: {
 *   screen: 'list' | 'detail' | 'seats' | 'view',
 *   performanceId, scheduleId, party,
 *   schedules,        // 회차를 모르는 화면에서 보여 줄 회차 선택 칩 (S02)
 *   selectedSeatIds,  // 지금 고른 좌석 ("이 자리 어때?" 질문용)
 *   canCompare,       // S04(1명)에서만 true
 *   onCompare(seatCode) // "비교에 추가"
 * }
 */
export const useChatStore = defineStore('chat', () => {
  const open = ref(false);
  const context = shallowRef({ screen: 'list' });
  const messages = ref([]);
  /** 추천받은 좌석 코드. S03 배치도가 초록 테두리로 표시한다. */
  const recommendedCodes = ref([]);
  /** 그 추천이 어느 회차의 것인지 */
  const recommendedScheduleId = ref(null);

  function setContext(value) {
    context.value = value;
  }

  function resetContext() {
    context.value = { screen: 'list' };
  }

  function resetConversation() {
    messages.value = [];
    recommendedCodes.value = [];
    recommendedScheduleId.value = null;
  }

  function setRecommended(scheduleId, codes) {
    recommendedScheduleId.value = scheduleId;
    recommendedCodes.value = codes;
  }

  return { open, context, messages, recommendedCodes, recommendedScheduleId, setRecommended, setContext, resetContext, resetConversation };
});
