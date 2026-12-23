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
    <div class="header-inner">
      <RouterLink class="logo" :to="{ name: 'performances' }">
        <span class="wordmark">VVS</span>
        <span class="brand-name">View Venue Seat</span>
      </RouterLink>
      <nav class="nav" aria-label="주 메뉴">
        <RouterLink class="nav-link" :class="{ 'is-current': route.meta.nav === 'performances' }" :to="{ name: 'performances' }">공연</RouterLink>
        <RouterLink class="nav-link" :class="{ 'is-current': route.meta.nav === 'reservations' }" :to="{ name: 'reservations' }">내 예매</RouterLink>
        <template v-if="auth.isLoggedIn">
          <RouterLink class="member" :class="{ 'is-current': route.meta.nav === 'me' }" :to="{ name: 'my-info' }" title="내 정보">{{ auth.member?.name }} 님</RouterLink>
          <button type="button" class="nav-button" @click="logout">로그아웃</button>
        </template>
        <RouterLink v-else class="nav-button" :class="{ 'is-current': route.meta.nav === 'login' }" :to="{ name: 'login' }">로그인</RouterLink>
      </nav>
    </div>
  </header>
</template>

<style scoped>
.header {
  background: var(--color-page);
  border-bottom: 1px solid var(--color-border);
}
.header-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  max-width: var(--content-width);
  margin-inline: auto;
  padding: 8px var(--gutter);
  min-height: 72px;
}
.logo {
  display: flex;
  align-items: center;
  gap: 13px;
  text-decoration: none;
}
.wordmark {
  font-family: system-ui, sans-serif;
  font-size: 31px;
  font-weight: 900;
  letter-spacing: -0.065em;
  line-height: 1;
  color: var(--color-accent);
}
.brand-name {
  padding-left: 13px;
  border-left: 1px solid var(--color-border-nav);
  color: var(--color-text-sub);
  font-size: 12px;
  font-weight: 700;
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
  border-bottom-color: var(--color-accent);
}
.member {
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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
  border-color: var(--color-accent);
}
@media (max-width: 640px) {
  .header-inner { min-height: 64px; }
  .nav { gap: 14px; font-size: 13px; }
  .brand-name { display: none; }
  .nav-button { padding-inline: 10px; }
  .member { max-width: 68px; }
}
@media (max-width: 370px) {
  .member { display: none; }
}
.member { text-decoration: none; color: inherit; }
.member:hover,
.member.is-current { color: var(--color-accent); }
</style>
