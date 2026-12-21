import { http, USE_MOCK } from './http';
import * as mock from './mock';

/**
 * POST /api/ai/recommend
 * 요청 { scheduleId, message, history, selectedSeatIds } → { reply, understood, recommendations, fallback }
 * 백엔드가 AI를 두 번(조건 뽑기 → 설명 쓰기) 불러서 몇 초에서 20초쯤 걸린다. 40초가 지나면 끊는다.
 */
export const requestRecommendation = USE_MOCK
  ? mock.requestRecommendation
  : (payload) => http.post('/ai/recommend', payload, { timeout: 40000 });
