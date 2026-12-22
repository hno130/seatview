package com.ssafy.seatview.booking.dto;

import jakarta.validation.constraints.NotNull;

/** POST /api/payments 요청: 어느 예매를 결제할지 */
public record PaymentReadyRequest(
        @NotNull(message = "예매 번호 필요") Long reservationId) {
}
