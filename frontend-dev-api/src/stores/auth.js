import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { tokenStorage } from '@/api/http';
import * as authApi from '@/api/auth';
import { local } from '@/utils/storage';

const MEMBER_KEY = 'vvs.member';

function readMember() {
  try {
    return JSON.parse(local.get(MEMBER_KEY));
  } catch {
    return null;
  }
}

// 백엔드에 내 정보 API(/api/members/me)가 없어서, 로그인 응답의 회원 정보를 토큰과 함께 보관한다.
export const useAuthStore = defineStore('auth', () => {
  const token = ref(tokenStorage.get());
  const member = ref(token.value ? readMember() : null);
  const isLoggedIn = computed(() => Boolean(token.value));

  function setSession({ accessToken, member: nextMember }) {
    token.value = accessToken;
    member.value = nextMember;
    tokenStorage.set(accessToken);
    local.set(MEMBER_KEY, JSON.stringify(nextMember));
  }

  function clear() {
    token.value = null;
    member.value = null;
    tokenStorage.clear();
    local.remove(MEMBER_KEY);
  }

  async function login(payload) {
    setSession(await authApi.login(payload));
  }

  async function signup(payload) {
    setSession(await authApi.signup(payload));
  }

  return { token, member, isLoggedIn, login, signup, clear };
});
