package com.ssafy.seatview.booking.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/** POST /api/payments/confirm 요청: 토스 successUrl에 붙어 온 세 값 그대로 */
public record PaymentConfirmRequest(
        @NotBlank(message = "결제 키 필요") String paymentKey,
        @NotBlank(message = "주문 번호 필요") String orderId,
        @NotNull(message = "결제 금액 필요") Integer amount) {
}
