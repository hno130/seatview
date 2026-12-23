<script setup>
import { onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { fetchMe, updateMe, withdrawMe } from '@/api/members';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import BaseButton from '@/components/common/BaseButton.vue';
import ConfirmDialog from '@/components/common/ConfirmDialog.vue';
import MascotPortrait from '@/components/common/MascotPortrait.vue';
import VvsMascot from '@/components/common/VvsMascot.vue';

// 내 정보: 조회, 이름·비밀번호 수정, 회원 탈퇴. 이메일은 로그인 아이디라서 바꿀 수 없다.
const router = useRouter();
const auth = useAuthStore();
const toast = useToastStore();

const member = ref(null);
const loading = ref(true);
const failed = ref(false);

async function load() {
  loading.value = true;
  failed.value = false;
  try {
    member.value = await fetchMe();
    auth.setMember(member.value);
    nameForm.name = member.value.name;
  } catch (error) {
    if (error.status !== 401) failed.value = true;
  } finally {
    loading.value = false;
  }
}
onMounted(load);

// ---- 이름 ----
const nameForm = reactive({ name: '', error: '', busy: false });
async function saveName() {
  if (nameForm.busy) return;
  const name = nameForm.name.trim();
  nameForm.error = '';
  if (!name) nameForm.error = '이름을 입력해 주세요';
  else if (name.length > 30) nameForm.error = '이름은 30자까지 입력할 수 있어요';
  if (nameForm.error || name === member.value.name) return;
  nameForm.busy = true;
  try {
    member.value = await updateMe({ name });
    auth.setMember(member.value);
    nameForm.name = member.value.name;
    toast.show('이름을 바꿨어요.');
  } catch (error) {
    if (error.code === 'INVALID_REQUEST') nameForm.error = error.message;
    else if (error.code !== 'UNAUTHORIZED') toast.show(error.message);
  } finally {
    nameForm.busy = false;
  }
}

// ---- 비밀번호 ----
const pw = reactive({ current: '', next: '', again: '', busy: false });
const pwErrors = reactive({ current: '', next: '', again: '' });
async function savePassword() {
  if (pw.busy) return;
  Object.assign(pwErrors, { current: '', next: '', again: '' });
  if (!pw.current) pwErrors.current = '현재 비밀번호를 입력해 주세요';
  if (pw.next.length < 8 || pw.next.length > 64 || !pw.next.trim()) pwErrors.next = '비밀번호는 8자 이상 64자 이하로 입력해 주세요';
  else if (pw.next === pw.current) pwErrors.next = '현재 비밀번호와 다른 비밀번호를 입력해 주세요';
  if (pw.again !== pw.next) pwErrors.again = '새 비밀번호와 똑같이 입력해 주세요';
  if (pwErrors.current || pwErrors.next || pwErrors.again) return;
  pw.busy = true;
  try {
    await updateMe({ currentPassword: pw.current, newPassword: pw.next });
    Object.assign(pw, { current: '', next: '', again: '' });
    toast.show('비밀번호를 바꿨어요. 다음 로그인부터 새 비밀번호를 써 주세요.');
  } catch (error) {
    // 현재 비밀번호가 틀려도 401(LOGIN_FAILED)이다. 로그인이 풀린 것은 아니다.
    if (error.code === 'LOGIN_FAILED') pwErrors.current = '현재 비밀번호가 맞지 않아요';
    else if (error.code === 'INVALID_REQUEST') pwErrors.next = error.message;
    else if (error.code !== 'UNAUTHORIZED') toast.show(error.message);
  } finally {
    pw.busy = false;
  }
}

// ---- 탈퇴 ----
const leaving = reactive({ open: false, password: '', error: '', busy: false, blocked: false });
function openLeave() {
  Object.assign(leaving, { open: true, password: '', error: '', busy: false, blocked: false });
}
async function leave() {
  if (leaving.busy) return;
  leaving.error = '';
  if (!leaving.password) {
    leaving.error = '비밀번호를 입력해 주세요';
    return;
  }
  leaving.busy = true;
  try {
    await withdrawMe(leaving.password);
    leaving.open = false;
    auth.clear();
    toast.show('탈퇴했어요. 그동안 이용해 주셔서 고마워요.');
    await router.replace({ name: 'performances' });
  } catch (error) {
    if (error.code === 'LOGIN_FAILED') leaving.error = '비밀번호가 맞지 않아요';
    else if (error.code === 'ACTIVE_RESERVATION_EXISTS') leaving.blocked = true;
    else if (error.code === 'UNAUTHORIZED') leaving.open = false;
    else leaving.error = error.message;
  } finally {
    leaving.busy = false;
  }
}
</script>

<template>
  <main class="page me">
    <div v-if="loading" class="skeleton loading" aria-busy="true" aria-label="내 정보를 불러오는 중이에요" />

    <section v-else-if="failed || !member" class="card center">
      <VvsMascot state="fail" :width="240" alt="" />
      <p>내 정보를 불러오지 못했어요.</p>
      <BaseButton size="md" variant="secondary" @click="load">다시 시도</BaseButton>
    </section>

    <template v-else>
      <header class="head">
        <MascotPortrait character="seat" />
        <div>
          <h1>내 정보</h1>
          <p>{{ member.name }} 님, 반가워요.</p>
        </div>
      </header>

      <section class="card" aria-labelledby="me-basic">
        <h2 id="me-basic">기본 정보</h2>
        <dl class="rows">
          <div><dt>회원 번호</dt><dd>{{ member.memberId }}</dd></div>
          <div><dt>이메일</dt><dd>{{ member.email }} <span class="hint">로그인 아이디라서 바꿀 수 없어요</span></dd></div>
        </dl>
        <form class="inline" novalidate @submit.prevent="saveName">
          <div class="field">
            <label for="me-name">이름</label>
            <input
              id="me-name"
              v-model="nameForm.name"
              type="text"
              autocomplete="name"
              maxlength="30"
              :class="{ 'is-error': nameForm.error }"
              :aria-describedby="nameForm.error ? 'me-name-error' : undefined"
            />
            <span v-if="nameForm.error" id="me-name-error" class="field-error">{{ nameForm.error }}</span>
          </div>
          <button type="submit" class="save" :disabled="nameForm.busy || nameForm.name.trim() === member.name">이름 저장</button>
        </form>
        <RouterLink class="link" :to="{ name: 'reservations' }">내 예매 보기 →</RouterLink>
      </section>

      <section class="card" aria-labelledby="me-password">
        <h2 id="me-password">비밀번호 바꾸기</h2>
        <form class="stack" novalidate @submit.prevent="savePassword">
          <!-- 비밀번호 관리 프로그램이 어느 계정인지 알 수 있게 아이디를 함께 둔다 -->
          <input class="sr-only" type="email" autocomplete="username" :value="member.email" readonly tabindex="-1" aria-hidden="true" />
          <div class="field">
            <label for="me-pw-current">현재 비밀번호</label>
            <input id="me-pw-current" v-model="pw.current" type="password" autocomplete="current-password" maxlength="64" :class="{ 'is-error': pwErrors.current }" :aria-describedby="pwErrors.current ? 'me-pw-current-error' : undefined" />
            <span v-if="pwErrors.current" id="me-pw-current-error" class="field-error">{{ pwErrors.current }}</span>
          </div>
          <div class="field">
            <label for="me-pw-next">새 비밀번호</label>
            <input id="me-pw-next" v-model="pw.next" type="password" autocomplete="new-password" maxlength="64" placeholder="8자 이상" :class="{ 'is-error': pwErrors.next }" :aria-describedby="pwErrors.next ? 'me-pw-next-error' : undefined" />
            <span v-if="pwErrors.next" id="me-pw-next-error" class="field-error">{{ pwErrors.next }}</span>
          </div>
          <div class="field">
            <label for="me-pw-again">새 비밀번호 확인</label>
            <input id="me-pw-again" v-model="pw.again" type="password" autocomplete="new-password" maxlength="64" :class="{ 'is-error': pwErrors.again }" :aria-describedby="pwErrors.again ? 'me-pw-again-error' : undefined" />
            <span v-if="pwErrors.again" id="me-pw-again-error" class="field-error">{{ pwErrors.again }}</span>
          </div>
          <button type="submit" class="save" :disabled="pw.busy">비밀번호 바꾸기</button>
        </form>
      </section>

      <section class="card" aria-labelledby="me-leave">
        <h2 id="me-leave">회원 탈퇴</h2>
        <p class="text">탈퇴하면 이름과 이메일이 지워지고 되돌릴 수 없어요. 예매와 결제 기록은 남아요. 결제 대기 중이거나 아직 시작하지 않은 공연의 예매가 있으면 먼저 취소해야 해요.</p>
        <div><BaseButton size="md" variant="danger" @click="openLeave">회원 탈퇴</BaseButton></div>
      </section>
    </template>

    <ConfirmDialog v-if="leaving.open" title="정말 탈퇴할까요?" label="회원 탈퇴 확인" @close="leaving.open = false">
      <template v-if="leaving.blocked">
        <p class="text">진행 중인 예매가 있어서 탈퇴할 수 없어요. 내 예매에서 예매를 취소한 뒤 다시 시도해 주세요.</p>
      </template>
      <form v-else class="stack" novalidate @submit.prevent="leave">
        <p class="text">본인 확인을 위해 비밀번호를 입력해 주세요. 탈퇴하면 되돌릴 수 없어요.</p>
        <input class="sr-only" type="email" autocomplete="username" :value="member.email" readonly tabindex="-1" aria-hidden="true" />
        <div class="field">
          <label for="me-leave-pw">비밀번호</label>
          <input id="me-leave-pw" v-model="leaving.password" type="password" autocomplete="current-password" maxlength="64" :class="{ 'is-error': leaving.error }" :aria-describedby="leaving.error ? 'me-leave-pw-error' : undefined" />
          <span v-if="leaving.error" id="me-leave-pw-error" class="field-error">{{ leaving.error }}</span>
        </div>
      </form>
      <template #actions>
        <template v-if="leaving.blocked">
          <BaseButton size="md" variant="secondary" @click="leaving.open = false">닫기</BaseButton>
          <BaseButton size="md" :to="{ name: 'reservations' }">내 예매로</BaseButton>
        </template>
        <template v-else>
          <BaseButton size="md" variant="secondary" :disabled="leaving.busy" @click="leaving.open = false">그만두기</BaseButton>
          <BaseButton size="md" variant="danger" :disabled="leaving.busy" @click="leave">탈퇴하기</BaseButton>
        </template>
      </template>
    </ConfirmDialog>
  </main>
</template>

<style scoped>
.me {
  max-width: 640px;
  padding: 36px 24px 72px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.loading { height: 360px; }
.head {
  --mascot-size: 60px;
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 4px;
}
.head h1 { margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.03em; }
.head p { margin: 2px 0 0; color: var(--color-text-sub); }
.card {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 24px;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
}
.center { align-items: center; padding: 48px 24px; text-align: center; color: var(--color-text-sub); }
.center p { margin: 0; }
h2 { margin: 0; font-size: 18px; font-weight: 700; }
.rows { display: flex; flex-direction: column; margin: 0; }
.rows > div {
  display: flex;
  gap: 16px;
  padding: 12px 0;
  border-bottom: 1px solid var(--color-divider);
  font-size: 15px;
}
.rows dt { flex: 0 0 84px; color: var(--color-text-sub); }
.rows dd { margin: 0; min-width: 0; overflow-wrap: anywhere; }
.hint { display: block; margin-top: 2px; font-size: 13px; color: var(--color-text-sub); }
.inline { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px; }
.inline .field { flex: 1 1 220px; }
.stack { display: flex; flex-direction: column; gap: 16px; }
.save {
  align-self: flex-start;
  min-height: 48px;
  padding: 0 20px;
  border: 0;
  border-radius: var(--radius-button);
  background: var(--color-primary);
  color: var(--color-on-primary);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.inline .save { align-self: flex-end; }
.inline:has(.field-error) .save { align-self: center; }
.save:hover:not(:disabled) { background: var(--color-primary-hover); }
.save:disabled { background: var(--color-disabled); color: var(--color-on-disabled); cursor: not-allowed; }
.link { align-self: flex-start; font-size: 14px; }
.text { margin: 0; font-size: 14px; line-height: 1.65; color: var(--color-text-sub); }
</style>
