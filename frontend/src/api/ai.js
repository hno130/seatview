import { http, USE_MOCK } from './http';
import * as mock from './mock';

/**
 * POST /api/ai/recommend
 * 요청 { scheduleId, message, history, selectedSeatIds } → { reply, understood, recommendations, fallback }
 * "10초 안에 응답" 규칙에 맞춰 10초가 지나면 끊는다.
 */
export const requestRecommendation = USE_MOCK
  ? mock.requestRecommendation
  : (payload) => http.post('/ai/recommend', payload, { timeout: 10000 });
