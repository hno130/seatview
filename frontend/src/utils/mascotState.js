/** VvsMascot이 그릴 수 있는 장면 */
export const MASCOT_STATES = ['basic', 'loading', 'success', 'fail', 'expired', 'taken', 'refund', 'empty'];

// 백엔드 오류 코드(ApiError.code) → 마스코트 장면(VvsMascot의 state)
const BY_CODE = {
  PAYMENT_FAILED: 'fail',
  PAYMENT_AMOUNT_MISMATCH: 'fail',
  REFUND_FAILED: 'fail',
  HOLD_EXPIRED: 'expired',
  BOOKING_CLOSED: 'expired',
  SEAT_UNAVAILABLE: 'taken',
  NOT_FOUND: 'empty',
};

/** 오류에 맞는 장면. 모르는 오류는 'fail' */
export function mascotStateFor(error) {
  return BY_CODE[error?.code] ?? 'fail';
}
