package com.ssafy.seatview.domain;

import java.time.LocalDateTime;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;

/** payment 테이블 한 행 (토스 결제 한 건) */
@Getter
@Setter
@NoArgsConstructor
@ToString
public class Payment {

    private Long paymentId;
    private Long reservationId;
    /** 서버가 발급한 주문 번호 (토스 결제창에 그대로 넘김) */
    private String orderId;
    /** 토스가 발급한 결제 키. 승인 전에는 null */
    private String paymentKey;
    /** 원 */
    private Integer amount;
    /** READY, DONE, CANCELED */
    private String status;
    private LocalDateTime requestedAt;
    private LocalDateTime approvedAt;
    private LocalDateTime canceledAt;
}
