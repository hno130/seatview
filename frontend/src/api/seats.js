import { http, USE_MOCK } from './http';
import * as mock from './mock';

/** GET /api/schedules/{scheduleId}/seats — 회차의 모든 좌석 상태 */
export const fetchSeats = USE_MOCK ? mock.fetchSeats : (scheduleId) => http.get(`/schedules/${scheduleId}/seats`);

/**
 * GET /api/schedules/{scheduleId}/seats/compare?seatIds=1,2
 * 백엔드는 좌석 코드가 아니라 seatId를 받는다.
 */
export const fetchSeatComparison = USE_MOCK
  ? mock.fetchSeatComparison
  : (scheduleId, seatIds) =>
      http.get(`/schedules/${scheduleId}/seats/compare`, { params: { seatIds: seatIds.join(',') } });
