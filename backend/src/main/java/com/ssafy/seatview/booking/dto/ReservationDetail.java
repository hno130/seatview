package com.ssafy.seatview.booking.dto;

import java.time.LocalDateTime;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class ReservationDetail {
    private Long reservationId;
    private Long memberId;              // 내 예매인지 확인용. 응답에는 넣지 않음
    private String status;              // PENDING, CONFIRMED, CANCELLED (DB 값 그대로)
    private Integer totalPrice;
    private LocalDateTime expiresAt;
    private String performanceTitle;
    private String venueName;
    private LocalDateTime startAt;
}