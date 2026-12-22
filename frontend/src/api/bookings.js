import { http, USE_MOCK } from './http';
import * as mock from './mock';

/**
 * POST /api/schedules/{scheduleId}/holds
 * 좌석을 선점하고 예매(PENDING)를 만든다 → { reservationId, seatCodes, totalPrice, heldUntil }
 */
export const holdSeats = USE_MOCK
  ? mock.holdSeats
  : (scheduleId, seatCodes) => http.post(`/schedules/${scheduleId}/holds`, { seatCodes });

/*
 * 예매 응답(ReservationResponse)은 네 API가 같다.
 * { reservationId, status, performanceTitle, venueName, startAt, expiresAt, totalPrice,
 *   seats: [{ seatCode, floor, section, rowLabel, seatNumber, gradeName, price }] }
 * status: PENDING(결제 대기) | EXPIRED(선점 시간 지남) | CONFIRMED(결제 완료) | CANCELLED(취소)
 */

/** GET /api/reservations/{reservationId} : 예매 하나 (S06) */
export const fetchReservation = USE_MOCK
  ? mock.fetchReservation
  : (reservationId) => http.get(`/reservations/${reservationId}`);

/** POST /api/reservations/{reservationId}/pay : 결제 확정. CONFIRMED가 된 예매를 돌려준다 */
export const confirmPayment = USE_MOCK
  ? mock.confirmPayment
  : (reservationId) => http.post(`/reservations/${reservationId}/pay`);

/** GET /api/reservations/me : 내 예매 목록 (예매 시각 최신순, 결제 대기·만료·취소 포함) */
export const fetchMyReservations = USE_MOCK ? mock.fetchMyReservations : () => http.get('/reservations/me');

/**
 * DELETE /api/reservations/{reservationId} : 예매 취소 (204).
 * 결제 전이면 선점을 풀고, 결제 뒤면 좌석을 다시 비운다. S06의 "취소하고 좌석으로"도 이 API다.
 */
export const cancelReservation = USE_MOCK
  ? mock.cancelReservation
  : (reservationId) => http.delete(`/reservations/${reservationId}`);
