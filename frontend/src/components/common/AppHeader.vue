<script setup>
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/auth';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();

function logout() {
  // 백엔드에 로그아웃 API가 없다(JWT). 토큰을 지우는 것으로 끝난다.
  auth.clear();
  router.push({ name: 'performances' });
}
</script>

<template>
  <header class="header">
    <RouterLink class="logo" :to="{ name: 'performances' }">VVS</RouterLink>
    <nav class="nav" aria-label="주 메뉴">
      <RouterLink class="nav-link" :class="{ 'is-current': route.meta.nav === 'performances' }" :to="{ name: 'performances' }">공연</RouterLink>
      <RouterLink class="nav-link" :class="{ 'is-current': route.meta.nav === 'reservations' }" :to="{ name: 'reservations' }">내 예매</RouterLink>
      <template v-if="auth.isLoggedIn">
        <span class="member">{{ auth.member?.name }} 님</span>
        <button type="button" class="nav-button" @click="logout">로그아웃</button>
      </template>
      <RouterLink v-else class="nav-button" :class="{ 'is-current': route.meta.nav === 'login' }" :to="{ name: 'login' }">로그인</RouterLink>
    </nav>
  </header>
</template>

<style scoped>
.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 0 40px;
  min-height: 64px;
  background: var(--color-card);
  border-bottom: 1px solid var(--color-border);
}
.logo {
  font-weight: 800;
  font-size: 20px;
  text-decoration: none;
  letter-spacing: -0.02em;
}
.nav {
  display: flex;
  align-items: center;
  gap: 28px;
  font-weight: 500;
}
.nav-link {
  text-decoration: none;
  padding: 12px 0;
  color: var(--color-text-sub);
  border-bottom: 2px solid transparent;
}
.nav-link.is-current {
  color: var(--color-text);
  border-bottom-color: var(--color-text);
}
.member {
  font-weight: 700;
}
.nav-button {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 18px;
  text-decoration: none;
  cursor: pointer;
  border: 1px solid var(--color-border-nav);
  border-radius: var(--radius-input);
  background: var(--color-card);
  font-weight: 500;
}
.nav-button.is-current {
  border-color: var(--color-text);
}
@media (max-width: 640px) {
  .header { padding: 0 20px; }
  .nav { gap: 16px; }
}
</style>
