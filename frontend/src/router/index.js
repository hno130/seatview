import { createMemoryHistory, createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth';

const routes = [
  { path: '/', name: 'performances', component: () => import('@/views/PerformanceListView.vue'), meta: { nav: 'performances' } },
  {
    path: '/performances/:performanceId',
    name: 'performance',
    component: () => import('@/views/PerformanceDetailView.vue'),
    props: true,
    meta: { nav: 'performances', step: 1 },
  },
  {
    // 좌석 API가 공연 정보를 주지 않아 performanceId를 쿼리로 함께 넘긴다.
    path: '/schedules/:scheduleId/seats',
    name: 'seats',
    component: () => import('@/views/SeatSelectView.vue'),
    props: true,
    meta: { nav: 'performances', step: 2 },
  },
  {
    path: '/schedules/:scheduleId/view',
    name: 'seat-view',
    component: () => import('@/views/SeatViewView.vue'),
    props: true,
    meta: { nav: 'performances', step: 3 },
  },
  { path: '/me', name: 'my-info', component: () => import('@/views/MyInfoView.vue'), meta: { requiresAuth: true, nav: 'me' } },
  { path: '/login', name: 'login', component: () => import('@/views/LoginView.vue'), meta: { nav: 'login' } },
  {
    path: '/reservations/:reservationId/payment',
    name: 'payment',
    component: () => import('@/views/PaymentView.vue'),
    props: true,
    meta: { requiresAuth: true, step: 4, hideChat: true },
  },
  {
    // 토스가 결제 뒤에 돌려보내는 주소. 성공이면 paymentKey·orderId·amount, 실패면 code·message가 쿼리로 붙는다.
    path: '/payments/:result(success|fail)',
    name: 'payment-result',
    component: () => import('@/views/PaymentResultView.vue'),
    props: true,
    meta: { requiresAuth: true, step: 4, hideChat: true },
  },
  {
    path: '/reservations/:reservationId(\\d+)',
    name: 'reservation-detail',
    component: () => import('@/views/ReservationDetailView.vue'),
    props: true,
    meta: { requiresAuth: true, nav: 'reservations' },
  },
  {
    path: '/reservations',
    name: 'reservations',
    component: () => import('@/views/ReservationsView.vue'),
    meta: { requiresAuth: true, nav: 'reservations' },
  },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/views/NotFoundView.vue'), meta: { hideChat: true } },
];

const router = createRouter({
  // 주소를 바꿀 수 없는 곳(미리 보기 페이지)에 올릴 때는 메모리 방식으로 돌린다.
  history: import.meta.env.VITE_ROUTER_MODE === 'memory' ? createMemoryHistory() : createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
});

router.beforeEach((to) => {
  const auth = useAuthStore();
  if (to.meta.requiresAuth && !auth.isLoggedIn) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }
  return true;
});

export default router;
