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
 * 아래 네 개는 백엔드(dev)에 아직 없다. 경로와 응답이 정해지지 않아
 * VITE_USE_MOCK 값과 상관없이 고정 응답으로 돌아간다.
 * TODO(백엔드 확인): API가 생기면 위 함수들처럼 실제 호출로 바꾼다.
 */

/** 결제 확정: 선점한 예매를 SOLD로 바꾼다 */
export const confirmPayment = mock.confirmPayment;

/** 선점 풀기 (S06의 "취소하고 좌석으로") */
export const releaseHold = mock.releaseHold;

/** 내 예매 목록 (예매 시각 최신순, 취소한 예매 포함) */
export const fetchMyReservations = mock.fetchMyReservations;

/** 예매 취소 */
export const cancelReservation = mock.cancelReservation;

/** 고정 응답으로 돌아가는 API 이름. 화면의 안내와 README에 쓴다. */
export const MOCKED_BOOKING_APIS = ['confirmPayment', 'releaseHold', 'fetchMyReservations', 'cancelReservation'];
