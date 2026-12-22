<script setup>
import { computed, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useBookingFlow } from '@/composables/useBookingFlow';
import { useAuthStore } from '@/stores/auth';
import { useBookingStore } from '@/stores/booking';
import { useToastStore } from '@/stores/toast';
import { seatName } from '@/utils/format';
import BaseButton from '@/components/common/BaseButton.vue';
import VvsMascot from '@/components/common/VvsMascot.vue';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const booking = useBookingStore();
const toast = useToastStore();
const { submitHold } = useBookingFlow();

const mode = ref('login');
const busy = ref(false);
const form = reactive({ email: '', password: '', name: '' });
const errors = reactive({ email: '', password: '', name: '' });

const intent = computed(() => booking.intent);
const redirect = computed(() => (typeof route.query.redirect === 'string' ? route.query.redirect : null));
const banner = computed(() => {
  if (!intent.value) return null;
  const count = intent.value.seats.length;
  return count > 1
    ? { title: `${count}석을 예매하려고 해요`, text: '로그인하면 고른 자리를 5분 동안 한꺼번에 잡아 둬요.' }
    : { title: `${seatName(intent.value.seats[0].seatCode)}을 예매하려고 해요`, text: '로그인하면 이 자리를 5분 동안 잡아 둬요.' };
});

function switchMode(next) {
  mode.value = next;
  Object.assign(errors, { email: '', password: '', name: '' });
}

function validate() {
  Object.assign(errors, { email: '', password: '', name: '' });
  if (!/^\S+@\S+\.\S+$/.test(form.email)) errors.email = '이메일 형식을 확인해 주세요';
  if (mode.value === 'signup') {
    if (form.password.length < 8 || form.password.length > 64) errors.password = '비밀번호는 8자 이상 64자 이하로 입력해 주세요';
    if (!form.name.trim()) errors.name = '이름을 입력해 주세요';
  } else if (!form.password) {
    errors.password = '비밀번호를 입력해 주세요';
  }
  return !errors.email && !errors.password && !errors.name;
}

async function submit() {
  if (busy.value || !validate()) return;
  busy.value = true;
  try {
    if (mode.value === 'login') await auth.login({ email: form.email, password: form.password });
    else await auth.signup({ email: form.email, name: form.name.trim(), password: form.password });
    // 하던 예매가 있으면 이어서 선점한다. 없으면 오던 화면으로.
    if (booking.intent) await submitHold();
    else await router.replace(redirect.value ?? { name: 'performances' });
  } catch (error) {
    if (error.code === 'LOGIN_FAILED') errors.password = '이메일이나 비밀번호가 맞지 않아요';
    else if (error.code === 'DUPLICATE_EMAIL') errors.email = '이미 가입된 이메일이에요';
    else if (error.code === 'INVALID_REQUEST') errors.password = error.message;
    else toast.show(error.message);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <main class="page login">
    <div v-if="banner" class="banner">
      <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none"><rect x="4" y="9" width="16" height="9" rx="2" stroke="currentColor" stroke-width="2" /><path d="M7 9V6a2 2 0 012-2h6a2 2 0 012 2v3M7 18v2M17 18v2" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
      <div>
        <span class="banner-title">{{ banner.title }}</span>
        <span class="banner-text">{{ banner.text }}</span>
      </div>
    </div>

    <div v-if="!banner" class="hello"><VvsMascot :width="260" /></div>

    <form class="card" novalidate @submit.prevent="submit">
      <h1>{{ mode === 'login' ? '로그인' : '회원가입' }}</h1>

      <div class="field">
        <label for="auth-email">이메일</label>
        <input
          id="auth-email"
          v-model.trim="form.email"
          type="email"
          autocomplete="email"
          maxlength="100"
          placeholder="name@example.com"
          :class="{ 'is-error': errors.email }"
          :aria-describedby="errors.email ? 'auth-email-error' : undefined"
        />
        <span v-if="errors.email" id="auth-email-error" class="field-error">{{ errors.email }}</span>
      </div>

      <div class="field">
        <label for="auth-password">비밀번호</label>
        <input
          id="auth-password"
          v-model="form.password"
          type="password"
          maxlength="64"
          :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
          :class="{ 'is-error': errors.password }"
          :aria-describedby="errors.password ? 'auth-password-error' : undefined"
        />
        <span v-if="errors.password" id="auth-password-error" class="field-error">{{ errors.password }}</span>
      </div>

      <div v-if="mode === 'signup'" class="field">
        <label for="auth-name">이름</label>
        <input
          id="auth-name"
          v-model="form.name"
          type="text"
          autocomplete="name"
          maxlength="30"
          :class="{ 'is-error': errors.name }"
          :aria-describedby="errors.name ? 'auth-name-error' : undefined"
        />
        <span v-if="errors.name" id="auth-name-error" class="field-error">{{ errors.name }}</span>
      </div>

      <button type="submit" class="submit" :disabled="busy">
        {{ mode === 'signup' ? '가입하기' : intent ? '로그인하고 계속하기' : '로그인' }}
      </button>

      <p class="switch">
        <template v-if="mode === 'login'">
          아직 회원이 아니라면 <button type="button" @click="switchMode('signup')">회원가입</button>
        </template>
        <template v-else>
          이미 회원이라면 <button type="button" @click="switchMode('login')">로그인</button>
        </template>
      </p>
    </form>

    <RouterLink v-if="intent && redirect" class="text-link back" :to="redirect">시야 화면으로 돌아가기</RouterLink>
  </main>
</template>

<style scoped>
.hello { display: flex; justify-content: center; margin-bottom: 16px; }
.login {
  max-width: 440px;
  padding: 48px 24px 64px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.banner {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 16px 18px;
  background: var(--color-info-bg);
  border: 1px solid var(--color-info-border);
  border-radius: var(--radius-card-sm);
  font-size: 14px;
  color: var(--color-accent);
}
.banner svg { flex: 0 0 24px; }
.banner div { display: flex; flex-direction: column; gap: 2px; }
.banner-title { font-weight: 700; color: var(--color-text); }
.banner-text { color: var(--color-info-text); }
.card {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 32px 28px;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
}
.card h1 {
  margin: 0;
  font-size: 24px;
  font-weight: 800;
  letter-spacing: -0.02em;
}
.submit {
  min-height: 52px;
  border: 0;
  border-radius: var(--radius-button);
  background: var(--color-primary);
  color: var(--color-on-primary);
  font-weight: 700;
  font-size: 16px;
  cursor: pointer;
}
.submit:disabled {
  background: var(--color-disabled);
  color: var(--color-on-disabled);
  cursor: not-allowed;
}
.switch {
  margin: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 14px;
  color: var(--color-text-sub);
}
.switch button {
  min-height: 44px;
  padding: 0 6px;
  border: 0;
  background: none;
  font-weight: 700;
  color: var(--color-text);
  text-decoration: underline;
  cursor: pointer;
}
.back { align-self: center; padding: 12px; }
</style>
