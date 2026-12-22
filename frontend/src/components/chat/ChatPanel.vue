<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import { useRouter } from 'vue-router';
import { requestRecommendation } from '@/api/ai';
import { useChatStore } from '@/stores/chat';
import { formatWon } from '@/utils/format';
import MascotPortrait from '@/components/common/MascotPortrait.vue';
import ConditionForm from './ConditionForm.vue';
import RecommendationCard from './RecommendationCard.vue';

const emit = defineEmits(['close']);

const router = useRouter();
const chat = useChatStore();

const GREETING = '키, 원하는 자리(배우 가까이, 통로 쪽, 정면 등), 예산을 알려 주시면 지금 남은 자리에서 골라 드려요.';
const HISTORY_SIZE = 6;

const input = ref('');
const busy = ref(false);
const body = useTemplateRef('body');
const inputEl = useTemplateRef('inputEl');
/** 회차를 모르는 화면(S02)에서 칩으로 고른 회차 */
const chosenSchedule = ref(null);
let lastQuestion = '';
let nextId = 1;

const context = computed(() => chat.context);
const scheduleId = computed(() => context.value.scheduleId ?? chosenSchedule.value?.scheduleId ?? null);

watch(() => context.value.screen, () => {
  chosenSchedule.value = null;
});

function push(message) {
  chat.messages.push({ id: `${Date.now()}-${nextId}`, ...message });
  nextId += 1;
  nextTick(() => {
    if (body.value) body.value.scrollTop = body.value.scrollHeight;
  });
}

function history() {
  return chat.messages
    .filter((m) => m.kind === 'text')
    .slice(-HISTORY_SIZE)
    .map((m) => ({ role: m.role, content: m.text.slice(0, 2000) }));
}

async function ask(text) {
  const question = text.trim();
  if (!question || busy.value) return;
  const previous = history();
  push({ role: 'user', kind: 'text', text: question });
  lastQuestion = question;

  // 인원을 2명 이상 골라 두었고 질문에 인원 말이 없으면, 백엔드가 연석으로 찾도록 인원을 덧붙인다
  const party = context.value.party ?? 1;
  const mentionsCount = /\d\s*(명|석|자리)|혼자|둘이|커플|두\s*명|세\s*명|네\s*명/.test(question);
  const message = party > 1 && !mentionsCount ? `${question} (${party}명이 나란히)` : question;

  busy.value = true;
  try {
    const response = await requestRecommendation({
      scheduleId: scheduleId.value,
      message: message.slice(0, 300),
      history: previous,
      selectedSeatIds: (context.value.selectedSeatIds ?? []).slice(0, 4),
    });
    push({ role: 'assistant', kind: 'text', text: response.reply });
    if (!scheduleId.value && context.value.schedules?.length) {
      push({ role: 'assistant', kind: 'chips', schedules: context.value.schedules });
    }
    if (response.recommendations?.length) {
      push({ role: 'assistant', kind: 'recs', scheduleId: scheduleId.value, recommendations: response.recommendations });
      chat.setRecommended(scheduleId.value, response.recommendations.flatMap((r) => r.seats.map((s) => s.seatCode)));
    }
  } catch (error) {
    if (error.status === 429) {
      push({ role: 'assistant', kind: 'warn', text: '잠시 후 다시 물어봐 주세요.' });
    } else if (error.status === 400) {
      push({ role: 'assistant', kind: 'warn', text: error.message });
    } else {
      // AI가 응답하지 못하면 조건 직접 고르기 폼으로 바꾼다.
      push({ role: 'assistant', kind: 'warn', text: 'AI 응답이 늦어요. 조건을 직접 골라서 찾을 수 있어요.' });
      push({ role: 'assistant', kind: 'form' });
    }
  } finally {
    busy.value = false;
  }
}

function send() {
  const text = input.value;
  input.value = '';
  ask(text);
}

function chooseSchedule(schedule) {
  chosenSchedule.value = schedule;
  push({ role: 'user', kind: 'text', text: schedule.label });
  if (lastQuestion) ask(lastQuestion);
}

/**
 * 조건 직접 고르기.
 * 백엔드에 조건으로 바로 찾는 API가 없어서, 조건을 문장으로 만들어 같은 추천 API로 보낸다.
 * TODO(백엔드 확인): 조건 전용 API가 생기면 그쪽으로 바꾼다.
 */
function submitConditions(form) {
  const parts = [];
  if (form.heightCm) parts.push(`키 ${form.heightCm}cm`);
  if (form.budgetMax) parts.push(`${formatWon(form.budgetMax)} 이하`);
  if (form.distance === 'close') parts.push('배우 표정을 가까이');
  if (form.distance === 'whole') parts.push('무대 전체 구도');
  if (form.aisle) parts.push('통로 쪽');
  if (form.center) parts.push('정면 선호');
  ask(parts.length ? parts.join(', ') : '조건 상관없이 좋은 자리');
}

function viewSeats(message, recommendation) {
  emit('close');
  router.push({
    name: 'seat-view',
    params: { scheduleId: message.scheduleId },
    query: {
      performanceId: context.value.performanceId,
      party: recommendation.seats.length,
      codes: recommendation.seats.map((s) => s.seatCode).join(','),
    },
  });
}

function compareSeat(recommendation) {
  emit('close');
  context.value.onCompare?.(recommendation.seats[0].seatCode);
}

function onKeydown(event) {
  if (event.key === 'Escape') emit('close');
}

onMounted(() => {
  document.addEventListener('keydown', onKeydown);
  inputEl.value?.focus();
  if (body.value) body.value.scrollTop = body.value.scrollHeight;
});
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown));
</script>

<template>
  <section class="panel" role="dialog" aria-label="AI 좌석 추천">
    <div class="head">
      <span>AI 좌석 추천</span>
      <button type="button" class="close" aria-label="챗봇 닫기" @click="emit('close')">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
      </button>
    </div>

    <div ref="body" class="body" aria-live="polite">
      <div class="greeting">
        <MascotPortrait character="view" />
        <div class="greeting-content">
          <span class="speaker">뷰</span>
          <p class="bubble">{{ GREETING }}</p>
        </div>
      </div>
      <template v-for="message in chat.messages" :key="message.id">
        <p v-if="message.kind === 'text'" class="bubble" :class="{ 'bubble--user': message.role === 'user' }">{{ message.text }}</p>
        <p v-else-if="message.kind === 'warn'" class="bubble bubble--warn">{{ message.text }}</p>
        <div v-else-if="message.kind === 'chips'" class="chips">
          <button v-for="s in message.schedules" :key="s.scheduleId" type="button" class="chip" @click="chooseSchedule(s)">{{ s.label }}</button>
        </div>
        <template v-else-if="message.kind === 'recs'">
          <RecommendationCard
            v-for="rec in message.recommendations"
            :key="rec.rank"
            :recommendation="rec"
            :can-compare="Boolean(context.canCompare) && message.scheduleId === context.scheduleId"
            @view="viewSeats(message, rec)"
            @compare="compareSeat(rec)"
          />
        </template>
        <ConditionForm v-else-if="message.kind === 'form'" @submit="submitConditions" />
      </template>
      <p v-if="busy" class="bubble bubble--busy" role="status">자리를 찾는 중이에요…</p>
    </div>

    <form class="input-row" @submit.prevent="send">
      <label for="chat-input" class="sr-only">메시지</label>
      <input id="chat-input" ref="inputEl" v-model="input" type="text" maxlength="300" placeholder="예: 키 183이고 배우 표정 가까이요. 10만 원 이하" />
      <button type="submit" :disabled="busy || !input.trim()">보내기</button>
    </form>
  </section>
</template>

<style scoped>
.greeting {
  --mascot-size: 42px;
  display: flex;
  align-items: start;
  gap: 10px;
}
.greeting-content { min-width: 0; }
.speaker {
  display: inline-block;
  margin-bottom: 5px;
  color: var(--color-text-sub);
  font-size: 12px;
  font-weight: 700;
}
.greeting .bubble { max-width: 100%; }
.panel {
  position: fixed;
  right: 32px;
  bottom: 28px;
  z-index: 45;
  width: min(420px, calc(100vw - 32px));
  max-height: min(680px, calc(100vh - 56px));
  display: flex;
  flex-direction: column;
  background: var(--color-card);
  border: 1px solid var(--color-border-nav);
  border-radius: var(--radius-popup);
  overflow: hidden;
  box-shadow: var(--shadow-popup);
}
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 8px 8px 18px;
  background: var(--color-ai);
  color: #ffffff;
  font-weight: 700;
}
.close {
  width: 44px;
  height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: var(--radius-input);
  background: none;
  color: #ffffff;
  cursor: pointer;
}
.body {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  min-height: 320px;
  overflow-y: auto;
  background: var(--color-soft);
}
.bubble {
  margin: 0;
  align-self: flex-start;
  max-width: 88%;
  padding: 10px 14px;
  border-radius: 4px 14px 14px 14px;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  font-size: 14px;
  white-space: pre-line;
}
.bubble--user {
  align-self: flex-end;
  border-radius: 14px 4px 14px 14px;
  background: var(--color-ai);
  border-color: var(--color-ai);
  color: #ffffff;
}
.bubble--warn {
  background: var(--color-warn-bg);
  border-color: var(--color-warn-border);
  color: var(--color-warn-text);
}
.bubble--busy { color: var(--color-text-sub); }
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.chip {
  min-height: 44px;
  padding: 0 14px;
  border-radius: var(--radius-pill);
  background: var(--color-card);
  border: 1px solid var(--color-border-strong);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
}
.input-row {
  display: flex;
  gap: 8px;
  padding: 12px;
  border-top: 1px solid var(--color-border);
}
.input-row input {
  flex: 1 1 0;
  min-width: 0;
  height: 48px;
  padding: 0 14px;
  font-size: 14px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-button);
}
.input-row button {
  min-height: 48px;
  padding: 0 18px;
  border: 0;
  border-radius: var(--radius-button);
  background: var(--color-primary);
  color: var(--color-on-primary);
  font-weight: 700;
  cursor: pointer;
}
.input-row button:disabled {
  background: var(--color-disabled);
  color: var(--color-on-disabled);
  cursor: not-allowed;
}
@media (max-width: 640px) {
  .panel { right: 16px; bottom: 16px; }
}
</style>
