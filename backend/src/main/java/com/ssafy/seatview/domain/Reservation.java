package com.ssafy.seatview.domain;

import java.time.LocalDateTime;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;

/** reservation 테이블 한 행 (예매) */
@Getter
@Setter
@NoArgsConstructor
@ToString
public class Reservation {

    private Long reservationId;
    private Long memberId;
    private Long scheduleId;
    /** CONFIRMED, CANCELLED */
    private String status;
    /** 원 */
    private Integer totalPrice;
    private LocalDateTime reservedAt;
    /** 취소하지 않았으면 null */
    private LocalDateTime cancelledAt;
}
