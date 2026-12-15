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
    /** PENDING, CONFIRMED, CANCELLED */
    private String status;
    /** 원 */
    private Integer totalPrice;
    /** 예약 완료 시간 **/
    private LocalDateTime reservedAt;
    /** 예약 만료 시간 **/
    private LocalDateTime expiresAt;
    /** 결제 완료 시간 **/
    private LocalDateTime confirmedAt;
    /** 취소하지 않았으면 null */
    private LocalDateTime cancelledAt;
}
