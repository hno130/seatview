<script setup>
import { computed } from 'vue';
import { evidenceNote } from '@/venue/evidenceNotes';
import MascotPortrait from '@/components/common/MascotPortrait.vue';

const props = defineProps({
  /** 공연 상세 응답의 evidenceGrade: 'A' | 'B' | 'C' */
  grade: { type: String, default: null },
  /** 공연 상세 응답의 modelUrl. 장소별 설명을 찾는 데 쓴다 */
  modelUrl: { type: String, default: null },
  /** 접어 두고 누르면 펼친다(시야 화면 아래처럼 자리가 좁은 곳) */
  collapsible: { type: Boolean, default: false },
});

const note = computed(() => evidenceNote(props.grade, props.modelUrl));
</script>

<template>
  <component :is="collapsible ? 'details' : 'section'" v-if="note" class="evidence" :class="`evidence--${note.grade}`">
    <component :is="collapsible ? 'summary' : 'div'" class="head">
      <span class="grade" aria-hidden="true">{{ note.grade }}</span>
      <span class="head-text">
        <strong>예상 시야 근거 등급 {{ note.grade }}</strong>
        <span>{{ note.title }}</span>
      </span>
      <span v-if="collapsible" class="more">왜 이 등급인지 보기</span>
    </component>

    <div class="body">
      <div class="guide">
        <MascotPortrait character="venue" />
        <div class="guide-text">
          <p class="reason">{{ note.reason ?? note.body }}</p>
          <p v-if="note.reason" class="meaning">{{ note.body }}</p>
        </div>
      </div>
      <div v-if="note.confirmed.length || note.lacking.length" class="lists">
        <div v-if="note.confirmed.length" class="list">
          <h3>확인한 것</h3>
          <ul>
            <li v-for="item in note.confirmed" :key="item">{{ item }}</li>
          </ul>
        </div>
        <div v-if="note.lacking.length" class="list list--lacking">
          <h3>부족한 것</h3>
          <ul>
            <li v-for="item in note.lacking" :key="item">{{ item }}</li>
          </ul>
        </div>
      </div>
    </div>
  </component>
</template>

<style scoped>
.evidence {
  --tone-bg: var(--color-success-bg);
  --tone-border: var(--color-success-border);
  --tone-strong: var(--color-success-text);
  border: 1px solid var(--tone-border);
  border-radius: var(--radius-card-sm);
  background: var(--color-card);
  overflow: hidden;
}
.evidence--B {
  --tone-bg: var(--color-warn-bg);
  --tone-border: var(--color-warn-border);
  --tone-strong: var(--color-warn-text);
}
.evidence--C {
  --tone-bg: var(--color-pill-gray-bg);
  --tone-border: var(--color-border-strong);
  --tone-strong: var(--color-danger);
}
.head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  background: var(--tone-bg);
  list-style: none;
}
summary.head { cursor: pointer; }
summary.head::-webkit-details-marker { display: none; }
.grade {
  flex: none;
  width: 32px;
  height: 32px;
  border-radius: var(--radius-pill);
  background: var(--tone-strong);
  color: var(--tone-bg);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  font-weight: 700;
}
.head-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 13px;
  color: var(--color-text-sub);
}
.head-text strong {
  font-size: 14px;
  color: var(--color-text);
}
.more {
  margin-left: auto;
  font-size: 13px;
  font-weight: 700;
  color: var(--color-text);
  text-decoration: underline;
  white-space: nowrap;
}
details[open] .more { display: none; }
.body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px 16px;
}
.guide {
  --mascot-size: 46px;
  display: flex;
  align-items: start;
  gap: 12px;
}
.guide-text {
  display: grid;
  gap: 6px;
  min-width: 0;
}
.reason {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  line-height: 1.6;
}
.meaning {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--color-text-sub);
}
.lists {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 16px;
  margin-top: 4px;
}
.list h3 {
  margin: 0 0 6px;
  font-size: 13px;
  font-weight: 700;
  color: var(--color-success-text);
}
.list--lacking h3 { color: var(--color-danger); }
.list ul {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--color-text-sub);
}
</style>
