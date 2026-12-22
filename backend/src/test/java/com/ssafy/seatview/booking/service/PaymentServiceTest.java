package com.ssafy.seatview.booking.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.ResourceAccessException;

import com.ssafy.seatview.booking.client.TossPaymentClient;
import com.ssafy.seatview.booking.dto.PaymentConfirmRequest;
import com.ssafy.seatview.booking.dto.PaymentReadyResponse;
import com.ssafy.seatview.common.exception.BusinessException;
import com.ssafy.seatview.common.exception.ErrorCode;

/**
 * 토스 결제(PaymentService) 테스트.
 *
 * - 로컬 DB를 그대로 쓴다. 예매는 실제 HoldService로 만든다.
 * - 토스는 진짜로 부르지 않는다. TossPaymentClient를 mock으로 바꿔 끼우고,
 *   성공(아무것도 안 함), 거절(4xx), 토스 오류(5xx), 응답 없음(시간 초과)을 흉내 낸다.
 * - "승인 후 DB 실패"는 201자 paymentKey로 만든다 (payment_key가 VARCHAR(200)이라 markDone이 실패).
 * - 시작할 때 테스트 회원(toss-test-*)을 만들고, 끝나면 결제 → 예매 좌석 → 예매 → 좌석 → 회원 순서로 지운다.
 */
@SpringBootTest
class PaymentServiceTest {

    private static final String EMAIL_LIKE = "toss-test-%";
    private static final String PAYMENT_KEY = "tgen_test_payment_key_0001";

    @Autowired HoldService holdService;
    @Autowired ReservationService reservationService;
    @Autowired PaymentService paymentService;
    @Autowired JdbcTemplate jdbc;

    @MockitoBean TossPaymentClient toss;

    Long scheduleId;
    Long me;
    Long other;

    @BeforeEach
    void setUp() {
        cleanUp();

        List<Long> schedules = jdbc.queryForList("""
                SELECT schedule_id FROM schedule
                 WHERE booking_open_at <= NOW() AND start_at > NOW()
                 ORDER BY schedule_id LIMIT 1""", Long.class);
        assertThat(schedules).as("예매 가능한 회차가 없음 (booking_open_at, start_at 확인)").isNotEmpty();
        scheduleId = schedules.get(0);

        me = createMember("toss-test-me@test.local");
        other = createMember("toss-test-other@test.local");
    }

    @AfterEach
    void tearDown() {
        cleanUp();
    }

    // ==================================================================
    // A. 결제 준비 (ready)
    // ==================================================================

    @Test
    @DisplayName("결제 준비: payment READY, 금액은 예매 총액, 주문 번호는 토스 규칙(10~64자)")
    void readyCreatesReadyPayment() {
        Long id = hold(2);

        PaymentReadyResponse ready = paymentService.ready(id, me);

        assertThat(ready.amount()).isEqualTo(totalPrice(id));
        assertThat(ready.orderId()).matches("VVS-" + id + "-[0-9a-f]{10}");
        assertThat(ready.orderId().length()).isBetween(10, 64);
        assertThat(paymentStatus(ready.orderId())).isEqualTo("READY");
        verifyNoInteractions(toss);
    }

    @Test
    @DisplayName("결제 준비: 남의 예매 FORBIDDEN, 만료 HOLD_EXPIRED, 결제 끝난 예매 ALREADY_PROCESSED")
    void readyRejects() {
        Long id = hold(1);
        assertCode(ErrorCode.FORBIDDEN, () -> paymentService.ready(id, other));

        Long paid = hold(1);
        reservationService.pay(paid, me);   // 모의 결제로 CONFIRMED
        assertCode(ErrorCode.ALREADY_PROCESSED, () -> paymentService.ready(paid, me));

        expire(id);
        assertCode(ErrorCode.HOLD_EXPIRED, () -> paymentService.ready(id, me));
    }

    // ==================================================================
    // B. 결제 승인 (confirm)
    // ==================================================================

    @Test
    @DisplayName("승인 성공: 좌석 SOLD, 예매 CONFIRMED, 결제 DONE, 토스 승인 1번, 취소 0번")
    void confirmSuccess() {
        List<String> seats = availableSeats(2);
        Long id = holdService.hold(scheduleId, me, seats).reservationId();
        PaymentReadyResponse ready = paymentService.ready(id, me);

        Long confirmed = paymentService.confirm(me, request(ready, PAYMENT_KEY));

        assertThat(confirmed).isEqualTo(id);
        assertThat(reservationStatus(id)).isEqualTo("CONFIRMED");
        assertThat(paymentStatus(ready.orderId())).isEqualTo("DONE");
        assertThat(paymentKey(ready.orderId())).isEqualTo(PAYMENT_KEY);
        seats.forEach(code -> assertThat(seatStatus(code)).isEqualTo("SOLD"));
        verify(toss).confirm(PAYMENT_KEY, ready.orderId(), ready.amount());
        verify(toss, never()).cancel(anyString(), anyString());
    }

    @Test
    @DisplayName("금액이 다르면 PAYMENT_AMOUNT_MISMATCH, 토스를 부르지 않고 아무것도 안 바뀜")
    void confirmAmountMismatch() {
        String seat = availableSeats(1).get(0);
        Long id = holdService.hold(scheduleId, me, List.of(seat)).reservationId();
        PaymentReadyResponse ready = paymentService.ready(id, me);

        PaymentConfirmRequest tampered = new PaymentConfirmRequest(PAYMENT_KEY, ready.orderId(), 100);
        assertCode(ErrorCode.PAYMENT_AMOUNT_MISMATCH, () -> paymentService.confirm(me, tampered));

        assertUnchanged(id, ready, seat);
        verifyNoInteractions(toss);
    }

    @Test
    @DisplayName("결제창에 있는 동안 마감이 지나면 HOLD_EXPIRED, 토스를 부르지 않음 (돈 안 나감)")
    void confirmExpired() {
        Long id = hold(1);
        PaymentReadyResponse ready = paymentService.ready(id, me);
        expire(id);

        assertCode(ErrorCode.HOLD_EXPIRED, () -> paymentService.confirm(me, request(ready, PAYMENT_KEY)));

        assertThat(reservationStatus(id)).isEqualTo("PENDING");
        assertThat(paymentStatus(ready.orderId())).isEqualTo("READY");
        verifyNoInteractions(toss);
    }

    @Test
    @DisplayName("두 번 승인하면 두 번째는 ALREADY_PROCESSED, 토스 승인은 1번만")
    void confirmTwice() {
        Long id = hold(1);
        PaymentReadyResponse ready = paymentService.ready(id, me);
        paymentService.confirm(me, request(ready, PAYMENT_KEY));

        assertCode(ErrorCode.ALREADY_PROCESSED, () -> paymentService.confirm(me, request(ready, PAYMENT_KEY)));

        verify(toss, times(1)).confirm(anyString(), anyString(), anyInt());
    }

    @Test
    @DisplayName("남의 주문 FORBIDDEN, 없는 주문 NOT_FOUND, 토스를 부르지 않음")
    void confirmForbiddenAndNotFound() {
        Long id = hold(1);
        PaymentReadyResponse ready = paymentService.ready(id, me);

        assertCode(ErrorCode.FORBIDDEN, () -> paymentService.confirm(other, request(ready, PAYMENT_KEY)));
        assertCode(ErrorCode.NOT_FOUND, () -> paymentService.confirm(me,
                new PaymentConfirmRequest(PAYMENT_KEY, "VVS-0-notexist00", ready.amount())));

        assertThat(reservationStatus(id)).isEqualTo("PENDING");
        verifyNoInteractions(toss);
    }

    // ==================================================================
    // C. 토스 실패와 보상 처리
    // ==================================================================

    @Test
    @DisplayName("토스가 거절(4xx)하면 PAYMENT_FAILED, 전부 롤백, 보상 취소 없음 (승인 안 됐으니까)")
    void tossRejects() {
        String seat = availableSeats(1).get(0);
        Long id = holdService.hold(scheduleId, me, List.of(seat)).reservationId();
        PaymentReadyResponse ready = paymentService.ready(id, me);
        doThrow(clientError(HttpStatus.FORBIDDEN, "REJECT_CARD_COMPANY"))
                .when(toss).confirm(anyString(), anyString(), anyInt());

        assertCode(ErrorCode.PAYMENT_FAILED, () -> paymentService.confirm(me, request(ready, PAYMENT_KEY)));

        assertUnchanged(id, ready, seat);
        verify(toss, never()).cancel(anyString(), anyString());
    }

    @Test
    @DisplayName("토스 응답이 없으면(시간 초과) PAYMENT_FAILED, 전부 롤백, 보상 취소 1번")
    void tossTimeoutCompensates() {
        String seat = availableSeats(1).get(0);
        Long id = holdService.hold(scheduleId, me, List.of(seat)).reservationId();
        PaymentReadyResponse ready = paymentService.ready(id, me);
        doThrow(new ResourceAccessException("Read timed out"))
                .when(toss).confirm(anyString(), anyString(), anyInt());

        assertCode(ErrorCode.PAYMENT_FAILED, () -> paymentService.confirm(me, request(ready, PAYMENT_KEY)));

        assertUnchanged(id, ready, seat);
        verify(toss, times(1)).cancel(eq(PAYMENT_KEY), anyString());
    }

    @Test
    @DisplayName("토스 내부 오류(5xx)면 PAYMENT_FAILED, 전부 롤백, 보상 취소 1번 (승인됐는지 모름)")
    void tossServerErrorCompensates() {
        String seat = availableSeats(1).get(0);
        Long id = holdService.hold(scheduleId, me, List.of(seat)).reservationId();
        PaymentReadyResponse ready = paymentService.ready(id, me);
        doThrow(serverError("FAILED_INTERNAL_SYSTEM_PROCESSING"))
                .when(toss).confirm(anyString(), anyString(), anyInt());

        assertCode(ErrorCode.PAYMENT_FAILED, () -> paymentService.confirm(me, request(ready, PAYMENT_KEY)));

        assertUnchanged(id, ready, seat);
        verify(toss, times(1)).cancel(eq(PAYMENT_KEY), anyString());
    }

    @Test
    @DisplayName("토스 승인 뒤 DB 기록이 실패하면 전부 롤백되고 보상 취소 1번 (돈은 나갔으니 돌려줌)")
    void dbFailureAfterApprovalCompensates() {
        String seat = availableSeats(1).get(0);
        Long id = holdService.hold(scheduleId, me, List.of(seat)).reservationId();
        PaymentReadyResponse ready = paymentService.ready(id, me);
        String tooLongKey = "k".repeat(201);   // payment_key VARCHAR(200) → markDone 실패

        assertThrows(DataAccessException.class, () -> paymentService.confirm(me, request(ready, tooLongKey)));

        assertUnchanged(id, ready, seat);
        verify(toss).confirm(tooLongKey, ready.orderId(), ready.amount());   // 승인은 됐고
        verify(toss, times(1)).cancel(eq(tooLongKey), anyString());           // 그래서 취소함
    }

    @Test
    @DisplayName("보상 취소마저 실패해도 사용자에게는 원래 오류(PAYMENT_FAILED)가 간다 (로그만 남김)")
    void compensationFailureDoesNotHideOriginalError() {
        Long id = hold(1);
        PaymentReadyResponse ready = paymentService.ready(id, me);
        doThrow(new ResourceAccessException("Read timed out"))
                .when(toss).confirm(anyString(), anyString(), anyInt());
        doThrow(new ResourceAccessException("Read timed out"))
                .when(toss).cancel(anyString(), anyString());

        assertCode(ErrorCode.PAYMENT_FAILED, () -> paymentService.confirm(me, request(ready, PAYMENT_KEY)));

        assertThat(reservationStatus(id)).isEqualTo("PENDING");
        verify(toss, times(1)).cancel(eq(PAYMENT_KEY), anyString());
    }

    // ==================================================================
    // D. 예매 취소의 환불 단계 (ReservationService.cancelReservation → refund)
    // ==================================================================

    @Test
    @DisplayName("토스로 결제한 예매를 취소하면 토스 취소 1번, 결제 CANCELED, 예매 CANCELLED, 좌석 AVAILABLE")
    void cancelRefunds() {
        List<String> seats = availableSeats(2);
        Long id = holdService.hold(scheduleId, me, seats).reservationId();
        PaymentReadyResponse ready = paymentService.ready(id, me);
        paymentService.confirm(me, request(ready, PAYMENT_KEY));

        reservationService.cancelReservation(id, me);

        assertThat(reservationStatus(id)).isEqualTo("CANCELLED");
        assertThat(paymentStatus(ready.orderId())).isEqualTo("CANCELED");
        seats.forEach(code -> assertThat(seatStatus(code)).isEqualTo("AVAILABLE"));
        verify(toss).cancel(PAYMENT_KEY, "사용자 예매 취소");
    }

    @Test
    @DisplayName("토스 환불이 실패하면 REFUND_FAILED, 예매 CONFIRMED·결제 DONE·좌석 SOLD 그대로")
    void refundFailureRollsBack() {
        String seat = availableSeats(1).get(0);
        Long id = holdService.hold(scheduleId, me, List.of(seat)).reservationId();
        PaymentReadyResponse ready = paymentService.ready(id, me);
        paymentService.confirm(me, request(ready, PAYMENT_KEY));
        doThrow(serverError("FAILED_REFUND_PROCESS")).when(toss).cancel(anyString(), anyString());

        assertCode(ErrorCode.REFUND_FAILED, () -> reservationService.cancelReservation(id, me));

        assertThat(reservationStatus(id)).isEqualTo("CONFIRMED");
        assertThat(paymentStatus(ready.orderId())).isEqualTo("DONE");
        assertThat(seatStatus(seat)).isEqualTo("SOLD");
    }

    @Test
    @DisplayName("토스가 '이미 취소된 결제'라고 하면 환불된 것으로 보고 취소를 마친다 (재시도 정리)")
    void refundAlreadyCanceledCompletes() {
        String seat = availableSeats(1).get(0);
        Long id = holdService.hold(scheduleId, me, List.of(seat)).reservationId();
        PaymentReadyResponse ready = paymentService.ready(id, me);
        paymentService.confirm(me, request(ready, PAYMENT_KEY));
        doThrow(clientError(HttpStatus.BAD_REQUEST, "ALREADY_CANCELED_PAYMENT"))
                .when(toss).cancel(anyString(), anyString());

        reservationService.cancelReservation(id, me);

        assertThat(reservationStatus(id)).isEqualTo("CANCELLED");
        assertThat(paymentStatus(ready.orderId())).isEqualTo("CANCELED");
        assertThat(seatStatus(seat)).isEqualTo("AVAILABLE");
    }

    @Test
    @DisplayName("모의 결제(/pay)로 확정한 예매는 토스 결제가 없으니 토스를 부르지 않고 취소된다")
    void cancelMockPaidSkipsRefund() {
        Long id = hold(1);
        reservationService.pay(id, me);

        reservationService.cancelReservation(id, me);

        assertThat(reservationStatus(id)).isEqualTo("CANCELLED");
        verifyNoInteractions(toss);
    }

    @Test
    @DisplayName("결제 전(PENDING) 예매 취소는 환불 단계를 타지 않는다")
    void cancelPendingSkipsRefund() {
        Long id = hold(1);
        paymentService.ready(id, me);   // 결제창만 열고 닫은 경우

        reservationService.cancelReservation(id, me);

        assertThat(reservationStatus(id)).isEqualTo("CANCELLED");
        verifyNoInteractions(toss);
    }

    // ==================================================================
    // 도우미
    // ==================================================================

    private Long hold(int count) {
        return holdService.hold(scheduleId, me, availableSeats(count)).reservationId();
    }

    private PaymentConfirmRequest request(PaymentReadyResponse ready, String paymentKey) {
        return new PaymentConfirmRequest(paymentKey, ready.orderId(), ready.amount());
    }

    private void assertCode(ErrorCode expected, Runnable action) {
        BusinessException e = assertThrows(BusinessException.class, action::run);
        assertThat(e.getErrorCode()).isEqualTo(expected);
    }

    /** 승인이 실패했을 때: 예매 PENDING, 좌석 HELD, 결제 READY 그대로 */
    private void assertUnchanged(Long reservationId, PaymentReadyResponse ready, String seat) {
        assertThat(reservationStatus(reservationId)).as("예매 그대로").isEqualTo("PENDING");
        assertThat(confirmedAt(reservationId)).as("결제 시각 없음").isNull();
        assertThat(seatStatus(seat)).as("좌석 그대로").isEqualTo("HELD");
        assertThat(paymentStatus(ready.orderId())).as("결제 그대로").isEqualTo("READY");
        assertThat(paymentKey(ready.orderId())).as("결제 키 저장 안 됨").isNull();
    }

    /** 토스 오류 응답 본문: {"code": "...", "message": "..."} */
    private static byte[] tossBody(String code) {
        return ("{\"code\":\"" + code + "\",\"message\":\"테스트\"}").getBytes(StandardCharsets.UTF_8);
    }

    private static HttpClientErrorException clientError(HttpStatus status, String code) {
        return HttpClientErrorException.create(status, status.getReasonPhrase(), new HttpHeaders(),
                tossBody(code), StandardCharsets.UTF_8);
    }

    private static HttpServerErrorException serverError(String code) {
        return HttpServerErrorException.create(HttpStatus.INTERNAL_SERVER_ERROR, "Internal Server Error",
                new HttpHeaders(), tossBody(code), StandardCharsets.UTF_8);
    }

    private Long createMember(String email) {
        jdbc.update("INSERT INTO member (email, password_hash, name) VALUES (?, ?, ?)",
                email, "not-a-real-hash", "토스테스트");
        return jdbc.queryForObject("SELECT member_id FROM member WHERE email = ?", Long.class, email);
    }

    /** 이 회차의 빈 좌석 코드를 count개 고른다 */
    private List<String> availableSeats(int count) {
        List<String> codes = jdbc.queryForList("""
                SELECT s.seat_code FROM schedule_seat ss JOIN seat s ON s.seat_id = ss.seat_id
                 WHERE ss.schedule_id = ? AND ss.status = 'AVAILABLE'
                 ORDER BY s.seat_code LIMIT ?""", String.class, scheduleId, count);
        assertThat(codes).as("빈 좌석이 부족함").hasSize(count);
        return codes;
    }

    /** 결제 마감을 10분 전으로 돌린다 (예매와 좌석을 같은 값으로) */
    private void expire(Long reservationId) {
        LocalDateTime past = LocalDateTime.now().truncatedTo(ChronoUnit.SECONDS).minusMinutes(10);
        jdbc.update("""
                UPDATE schedule_seat ss
                  JOIN reservation_seat rs ON rs.schedule_seat_id = ss.schedule_seat_id
                   SET ss.held_until = ?
                 WHERE rs.reservation_id = ? AND ss.status = 'HELD'""", past, reservationId);
        jdbc.update("UPDATE reservation SET expires_at = ? WHERE reservation_id = ?", past, reservationId);
    }

    private String reservationStatus(Long id) {
        return jdbc.queryForObject("SELECT status FROM reservation WHERE reservation_id = ?", String.class, id);
    }

    private LocalDateTime confirmedAt(Long id) {
        return jdbc.queryForObject("SELECT confirmed_at FROM reservation WHERE reservation_id = ?",
                LocalDateTime.class, id);
    }

    private int totalPrice(Long id) {
        return jdbc.queryForObject("SELECT total_price FROM reservation WHERE reservation_id = ?", Integer.class, id);
    }

    private String paymentStatus(String orderId) {
        return jdbc.queryForObject("SELECT status FROM payment WHERE order_id = ?", String.class, orderId);
    }

    private String paymentKey(String orderId) {
        return jdbc.queryForObject("SELECT payment_key FROM payment WHERE order_id = ?", String.class, orderId);
    }

    private String seatStatus(String code) {
        return jdbc.queryForObject("""
                SELECT ss.status FROM schedule_seat ss JOIN seat s ON s.seat_id = ss.seat_id
                 WHERE ss.schedule_id = ? AND s.seat_code = ?""", String.class, scheduleId, code);
    }

    /** 테스트 회원의 결제 → 예매 좌석 → 예매 → 좌석 → 회원 순서로 지운다 (FK 순서) */
    private void cleanUp() {
        jdbc.update("""
                DELETE p FROM payment p
                  JOIN reservation r ON r.reservation_id = p.reservation_id
                  JOIN member m      ON m.member_id = r.member_id
                 WHERE m.email LIKE ?""", EMAIL_LIKE);
        jdbc.update("""
                DELETE rs FROM reservation_seat rs
                  JOIN reservation r ON r.reservation_id = rs.reservation_id
                  JOIN member m      ON m.member_id = r.member_id
                 WHERE m.email LIKE ?""", EMAIL_LIKE);
        jdbc.update("""
                DELETE r FROM reservation r
                  JOIN member m ON m.member_id = r.member_id
                 WHERE m.email LIKE ?""", EMAIL_LIKE);
        jdbc.update("""
                UPDATE schedule_seat
                   SET status = 'AVAILABLE', held_by = NULL, held_until = NULL
                 WHERE held_by IN (SELECT member_id FROM member WHERE email LIKE ?)""", EMAIL_LIKE);
        jdbc.update("DELETE FROM member WHERE email LIKE ?", EMAIL_LIKE);
    }
}
