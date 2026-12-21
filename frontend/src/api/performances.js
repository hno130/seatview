import { http, USE_MOCK } from './http';
import * as mock from './mock';

/** GET /api/performances */
export const fetchPerformances = USE_MOCK ? mock.fetchPerformances : () => http.get('/performances');

/** GET /api/performances/{performanceId} */
export const fetchPerformance = USE_MOCK
  ? mock.fetchPerformance
  : (performanceId) => http.get(`/performances/${performanceId}`);

/** GET /api/performances/{performanceId}/schedules */
export const fetchSchedules = USE_MOCK
  ? mock.fetchSchedules
  : (performanceId) => http.get(`/performances/${performanceId}/schedules`);

/** GET /api/performances/{performanceId}/grades */
export const fetchGrades = USE_MOCK
  ? mock.fetchGrades
  : (performanceId) => http.get(`/performances/${performanceId}/grades`);
