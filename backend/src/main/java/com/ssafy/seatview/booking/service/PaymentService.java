package com.ssafy.seatview.booking.service;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClientResponseException;

import com.ssafy.seatview.booking.client.TossPaymentClient;
import com.ssafy.seatview.booking.dao.PaymentDao;
import com.ssafy.seatview.booking.dao.ReservationDao;
import com.ssafy.seatview.booking.dto.PaymentConfirmRequest;
import com.ssafy.seatview.booking.dto.PaymentReadyResponse;
import com.ssafy.seatview.common.exception.BusinessException;
import com.ssafy.seatview.common.exception.ErrorCode;
import com.ssafy.seatview.domain.Payment;
import com.ssafy.seatview.domain.Reservation;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * 토스 결제.
 *
 * - ready, confirm: 결제 유스케이스의 조율자. 순서를 여기서 정한다.
 * - refund: 예매 취소(ReservationService.cancelReservation)가 부르는 환불 단계.
 *
 * 규칙
 * - 잠금은 항상 예매 → 결제 순서
 * - 토스 호출은 DB 변경 다음, 맨 마지막 (실패하면 예외 하나로 전부 롤백)
 * - ReservationService를 주입받지 않는다 (ReservationService → RefundHandler(=이 클래스)라서 순환)
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class PaymentService implements RefundHandler {

    private final PaymentDao pDao;
    private final ReservationDao rDao;
    private final TossPaymentClient toss;

    /** 결제 준비: 주문 번호를 발급하고 payment를 READY로 만든다. 금액은 서버가 정한다 */
    @Transactional
    public PaymentReadyResponse ready(Long reservationId, Long memberId) {
        LocalDateTime now = LocalDateTime.now().truncatedTo(ChronoUnit.SECONDS);

        Reservation r = rDao.findForUpdate(reservationId);
        checkPayable(r, memberId, now);

        Payment p = new Payment();
        p.setReservationId(reservationId);
        // 토스 규칙: 10~64자, 영문·숫자·-_= 만
        p.setOrderId("VVS-" + reservationId + "-" + UUID.randomUUID().toString().replace("-", "").substring(0, 10));
        p.setAmount(r.getTotalPrice());
        pDao.insertReady(p);

        return new PaymentReadyResponse(p.getOrderId(), p.getAmount());
    }

    /** 결제 승인: 검증 → 좌석 SOLD, 예매 CONFIRMED → 토스 승인 → 결제 DONE. 예매 번호를 돌려준다 */
    @Transactional
    public Long confirm(Long memberId, PaymentConfirmRequest req) {
        LocalDateTime now = LocalDateTime.now().truncatedTo(ChronoUnit.SECONDS);

        // 0. 주문 번호로 어느 예매인지 찾기
        Payment found = pDao.findByOrderId(req.orderId());
        if (found == null) throw new BusinessException(ErrorCode.NOT_FOUND, "존재하지 않는 주문");

        // 1. 잠금: 항상 예매 → 결제
        Reservation r = rDao.findForUpdate(found.getReservationId());
        Payment p = pDao.findForUpdate(found.getPaymentId());
        if (r == null) throw new IllegalStateException("결제에 예매가 없음: paymentId=" + found.getPaymentId());

        // 2. 검증은 토스를 부르기 전에 전부
        if (!r.getMemberId().equals(memberId)) throw new BusinessException(ErrorCode.FORBIDDEN);
        if (!"READY".equals(p.getStatus()) || !"PENDING".equals(r.getStatus())) {
            throw new BusinessException(ErrorCode.ALREADY_PROCESSED);
        }
        if (!p.getAmount().equals(req.amount())) throw new BusinessException(ErrorCode.PAYMENT_AMOUNT_MISMATCH);
        if (r.getExpiresAt().isBefore(now)) throw new BusinessException(ErrorCode.HOLD_EXPIRED);

        // 3. DB 변경 (모의 결제 ReservationService.pay와 같은 단계)
        int sold = rDao.sellSeats(r.getReservationId(), memberId, r.getExpiresAt());
        if (sold != rDao.countSeats(r.getReservationId())) {
            throw new BusinessException(ErrorCode.HOLD_EXPIRED);   // 일부만 팔리는 일 없이 롤백
        }
        rDao.markPaid(r.getReservationId(), now);

        // 4. 토스 승인은 맨 마지막
        try {
            toss.confirm(req.paymentKey(), req.orderId(), req.amount());
        } catch (RestClientResponseException e) {
            log.warn("토스 승인 실패: status={}, body={}", e.getStatusCode(), e.getResponseBodyAsString());
            if (e.getStatusCode().is5xxServerError()) {
                cancelIfNotCommitted(req.paymentKey());   // 토스 내부 오류: 승인됐는지 모름
            }
            throw new BusinessException(ErrorCode.PAYMENT_FAILED);   // 4xx는 거절: 돈 안 나감, 롤백만
        } catch (ResourceAccessException e) {
            log.warn("토스 승인 응답 없음: orderId={}", req.orderId(), e);
            cancelIfNotCommitted(req.paymentKey());       // 응답 없음: 승인됐을 수도 있음
            throw new BusinessException(ErrorCode.PAYMENT_FAILED, "결제 승인 응답 없음");
        }
        cancelIfNotCommitted(req.paymentKey());           // 승인 성공. 여기부터 롤백되면 토스 취소

        // 5. 승인 결과 기록
        pDao.markDone(p.getPaymentId(), req.paymentKey());
        return r.getReservationId();
    }

    /**
     * 환불 단계. ReservationService.cancelReservation의 트랜잭션 안에서 맨 마지막에 불린다.
     * 예매 행은 이미 잠겨 있고, 여기서 결제 행을 잠근다.
     */
    @Override
    @Transactional
    public void refund(Long reservationId, String reason) {
        Payment p = pDao.findDoneByReservationForUpdate(reservationId);
        if (p == null) return;   // 모의 결제(/pay)로 확정된 예매: 환불할 토스 결제가 없음

        pDao.markCanceled(p.getPaymentId());          // DB 먼저
        try {
            toss.cancel(p.getPaymentKey(), reason);   // 외부 호출은 맨 마지막
        } catch (RestClientResponseException e) {
            String body = e.getResponseBodyAsString();
            if (body.contains("ALREADY_CANCELED_PAYMENT")) {
                // 이미 환불됨 (지난번 취소가 토스에서는 됐는데 DB가 롤백된 경우). 원하던 결과라 그대로 진행
                log.warn("이미 취소된 토스 결제, DB만 맞춤: reservationId={}", reservationId);
                return;
            }
            log.warn("토스 취소 실패: status={}, body={}", e.getStatusCode(), body);
            throw new BusinessException(ErrorCode.REFUND_FAILED);    // 전부 롤백: 예매 CONFIRMED 그대로
        } catch (ResourceAccessException e) {
            // 환불됐는지 모름. 사용자가 다시 취소하면 위의 ALREADY_CANCELED_PAYMENT 분기로 정리된다
            log.error("토스 취소 응답 없음, 토스 결제내역 확인 필요: reservationId={}", reservationId, e);
            throw new BusinessException(ErrorCode.REFUND_FAILED);
        }
    }

    /** 결제할 수 있는 예매인지: 없음, 남의 것, 이미 처리됨, 마감 지남 */
    private void checkPayable(Reservation r, Long memberId, LocalDateTime now) {
        if (r == null) throw new BusinessException(ErrorCode.NOT_FOUND, "존재하지 않는 예매정보");
        if (!r.getMemberId().equals(memberId)) throw new BusinessException(ErrorCode.FORBIDDEN);
        if (!"PENDING".equals(r.getStatus())) throw new BusinessException(ErrorCode.ALREADY_PROCESSED);
        if (r.getExpiresAt().isBefore(now)) throw new BusinessException(ErrorCode.HOLD_EXPIRED);
    }

    /**
     * 보상: 이 트랜잭션이 커밋되지 않고 끝나면 토스 결제를 취소한다.
     * 메서드 안의 try-catch로는 커밋 실패를 못 잡아서, 트랜잭션이 끝난 뒤 불리는 afterCompletion에 건다.
     * 커밋 실패는 상태가 ROLLED_BACK이 아니라 UNKNOWN으로 올 때가 있어서 "커밋이 아니면 취소"로 판단한다.
     */
    private void cancelIfNotCommitted(String paymentKey) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status == STATUS_COMMITTED) return;
                try {
                    toss.cancel(paymentKey, "결제 처리 실패로 자동 취소");
                    log.warn("보상 취소 완료: paymentKey={}", paymentKey);
                } catch (RuntimeException e) {
                    log.error("보상 취소 실패, 토스 결제내역 확인 필요: paymentKey={}", paymentKey, e);
                }
            }
        });
    }
}
