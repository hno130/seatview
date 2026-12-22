package com.ssafy.seatview.booking.dto;

/** POST /api/payments 응답: 토스 결제창에 그대로 넘길 주문 번호와 금액 */
public record PaymentReadyResponse(String orderId, int amount) {
}
