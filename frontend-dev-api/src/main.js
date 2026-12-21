import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router';
import { setUnauthorizedHandler } from './api/http';
import { useAuthStore } from './stores/auth';
import './styles/base.css';

const app = createApp(App);
app.use(createPinia());
app.use(router);

// 401이면 하던 화면을 기억하고 로그인 화면으로 보낸다.
setUnauthorizedHandler(() => {
  useAuthStore().clear();
  const current = router.currentRoute.value;
  if (current.name !== 'login') router.push({ name: 'login', query: { redirect: current.fullPath } });
});

app.mount('#app');
