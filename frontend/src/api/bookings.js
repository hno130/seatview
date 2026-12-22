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

/** POST /api/reservations/{reservationId}/pay : 모의 결제 확정(토스 키가 없을 때). CONFIRMED가 된 예매를 돌려준다 */
export const confirmPayment = USE_MOCK
  ? mock.confirmPayment
  : (reservationId) => http.post(`/reservations/${reservationId}/pay`);

/**
 * POST /api/payments : 토스 결제 준비 → { orderId, amount }
 * 서버가 주문 번호와 금액을 정한다. 이 값을 그대로 토스 결제창에 넘긴다.
 */
export const readyPayment = USE_MOCK
  ? mock.readyPayment
  : (reservationId) => http.post('/payments', { reservationId: Number(reservationId) });

/**
 * POST /api/payments/confirm : 토스 결제 승인. 토스가 성공 주소에 붙여 준 세 값을 그대로 보낸다.
 * CONFIRMED가 된 예매를 돌려준다. 토스 승인을 기다리느라 오래 걸릴 수 있어 제한 시간을 늘렸다.
 */
export const confirmTossPayment = USE_MOCK
  ? mock.confirmTossPayment
  : ({ paymentKey, orderId, amount }) => http.post('/payments/confirm', { paymentKey, orderId, amount: Number(amount) }, { timeout: 45000 });

/** GET /api/reservations/me : 내 예매 목록 (예매 시각 최신순, 결제 대기·만료·취소 포함) */
export const fetchMyReservations = USE_MOCK ? mock.fetchMyReservations : () => http.get('/reservations/me');

/**
 * DELETE /api/reservations/{reservationId} : 예매 취소 (204).
 * 결제 전이면 선점을 풀고, 결제 뒤면 좌석을 다시 비운다. 토스로 결제한 예매는 서버가 환불까지 한다(실패하면 502 REFUND_FAILED, 예매는 그대로). S06의 "취소하고 좌석으로"도 이 API다.
 */
export const cancelReservation = USE_MOCK
  ? mock.cancelReservation
  : (reservationId) => http.delete(`/reservations/${reservationId}`, { timeout: 45000 }); // 환불(토스 호출)을 기다린다
