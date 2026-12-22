package com.ssafy.seatview.booking.service;

/**
 * 예매 취소의 환불 단계. 구현은 PaymentService.
 * ReservationService가 PaymentService를 직접 알지 않게 인터페이스로 둔다.
 */
public interface RefundHandler {

    /** 예매의 승인된 결제를 전액 취소한다. 승인된 결제가 없으면 아무것도 하지 않는다 */
    void refund(Long reservationId, String reason);
}
