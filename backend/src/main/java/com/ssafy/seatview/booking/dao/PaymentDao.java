package com.ssafy.seatview.booking.dao;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.seatview.domain.Payment;

@Mapper
public interface PaymentDao {

    /** 결제 준비: READY로 한 건 만든다. paymentId가 채워진다 */
    int insertReady(Payment payment);

    /** 주문 번호로 찾기 (잠금 없음, 어느 예매인지 알아내는 용도) */
    Payment findByOrderId(@Param("orderId") String orderId);

    /** 결제 행 잠그고 읽기. 잠금 순서는 항상 예매 → 결제 */
    Payment findForUpdate(@Param("paymentId") Long paymentId);

    /** 승인 성공 기록: READY → DONE */
    int markDone(@Param("paymentId") Long paymentId,
                 @Param("paymentKey") String paymentKey);

    /** 예매의 승인된 결제를 잠그고 읽기 (환불용). 없으면 null */
    Payment findDoneByReservationForUpdate(@Param("reservationId") Long reservationId);

    /** 환불 기록: DONE → CANCELED */
    int markCanceled(@Param("paymentId") Long paymentId);
}
