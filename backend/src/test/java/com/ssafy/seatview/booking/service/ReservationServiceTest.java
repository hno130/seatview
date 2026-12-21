package com.ssafy.seatview.booking.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

import com.ssafy.seatview.booking.dto.HoldResponse;
import com.ssafy.seatview.booking.dto.ReservationResponse;
import com.ssafy.seatview.booking.dto.ReservedSeat;
import com.ssafy.seatview.common.exception.BusinessException;
import com.ssafy.seatview.common.exception.ErrorCode;

/**
 * 예매 조회(S06)와 예매 취소 테스트.
 *
 * - 로컬 DB를 그대로 쓴다. 예매는 실제 HoldService로 만든다.
 * - 결제 API가 아직 없어서, "만료"와 "결제 완료"는 JdbcTemplate으로 DB 값을 바꿔서 만든다.
 * - 시작할 때 테스트 회원(rv-test-*)을 만들고, 끝나면 그 회원의 예매, 좌석 선점, 회원을 지운다.
 */
@SpringBootTest
class ReservationServiceTest {

    private static final String EMAIL_LIKE = "rv-test-%";

    @Autowired HoldService holdService;
    @Autowired ReservationService reservationService;
    @Autowired JdbcTemplate jdbc;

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

        me = createMember("rv-test-me@test.local");
        other = createMember("rv-test-other@test.local");
    }

    @AfterEach
    void tearDown() {
        cleanUp();
    }

    // ==================================================================
    // A. 예매 조회 (GET /api/reservations/{id})
    // ==================================================================

    @Test
    @DisplayName("방금 한 예매를 조회하면 PENDING과 공연, 장소, 회차, 좌석, 금액이 나온다")
    void getPending() {
        List<String> seats = availableSeats(2);
        HoldResponse hold = holdService.hold(scheduleId, me, seats);

        ReservationResponse res = reservationService.getReservationInfo(hold.reservationId(), me);

        assertThat(res.reservationId()).isEqualTo(hold.reservationId());
        assertThat(res.status()).isEqualTo("PENDING");
        assertThat(res.performanceTitle()).isNotBlank();
        assertThat(res.venueName()).isNotBlank();
        assertThat(res.startAt()).isNotNull();
        assertThat(res.expiresAt()).isEqualTo(hold.heldUntil());
        assertThat(res.totalPrice()).isEqualTo(hold.totalPrice());
        assertThat(res.seats()).extracting(ReservedSeat::getSeatCode).containsExactlyElementsOf(seats);
        assertThat(res.seats()).allSatisfy(s -> {
            assertThat(s.getGradeName()).isNotBlank();
            assertThat(s.getPrice()).isPositive();
        });
    }

    @Test
    @DisplayName("결제 마감이 지난 PENDING 예매는 EXPIRED로 보인다")
    void getExpired() {
        Long id = holdService.hold(scheduleId, me, availableSeats(1)).reservationId();
        expire(id);

        assertThat(reservationService.getReservationInfo(id, me).status()).isEqualTo("EXPIRED");
    }

    @Test
    @DisplayName("결제 완료, 취소된 예매는 DB 상태 그대로 보인다")
    void getConfirmedAndCancelled() {
        Long id = holdService.hold(scheduleId, me, availableSeats(1)).reservationId();

        markPaid(id);
        assertThat(reservationService.getReservationInfo(id, me).status()).isEqualTo("CONFIRMED");

        reservationService.cancelReservation(id, me);
        assertThat(reservationService.getReservationInfo(id, me).status()).isEqualTo("CANCELLED");
    }

    @Test
    @DisplayName("남의 예매는 FORBIDDEN, 없는 예매는 NOT_FOUND")
    void getForbiddenAndNotFound() {
        Long id = holdService.hold(scheduleId, me, availableSeats(1)).reservationId();

        BusinessException forbidden = assertThrows(BusinessException.class,
                () -> reservationService.getReservationInfo(id, other));
        assertThat(forbidden.getErrorCode()).isEqualTo(ErrorCode.FORBIDDEN);

        BusinessException notFound = assertThrows(BusinessException.class,
                () -> reservationService.getReservationInfo(-1L, me));
        assertThat(notFound.getErrorCode()).isEqualTo(ErrorCode.NOT_FOUND);
    }

    // ==================================================================
    // B. 예매 취소 (DELETE /api/reservations/{id})
    // ==================================================================

    @Test
    @DisplayName("결제 전 취소: 좌석이 빈자리가 되고 예매는 CANCELLED")
    void cancelPending() {
        List<String> seats = availableSeats(2);
        Long id = holdService.hold(scheduleId, me, seats).reservationId();

        reservationService.cancelReservation(id, me);

        assertThat(reservationStatus(id)).isEqualTo("CANCELLED");
        assertThat(cancelledAt(id)).isNotNull();
        for (String code : seats) {
            assertThat(seatStatus(code)).isEqualTo("AVAILABLE");
            assertThat(seatHolder(code)).isNull();
        }
    }

    @Test
    @DisplayName("결제 후 취소: 판 좌석이 빈자리가 되고 예매는 CANCELLED")
    void cancelConfirmed() {
        String seat = availableSeats(1).get(0);
        Long id = holdService.hold(scheduleId, me, List.of(seat)).reservationId();
        markPaid(id);
        assertThat(seatStatus(seat)).isEqualTo("SOLD");

        reservationService.cancelReservation(id, me);

        assertThat(reservationStatus(id)).isEqualTo("CANCELLED");
        assertThat(seatStatus(seat)).isEqualTo("AVAILABLE");
    }

    @Test
    @DisplayName("이미 취소한 예매를 다시 취소해도 에러 없이 그대로다")
    void cancelTwice() {
        Long id = holdService.hold(scheduleId, me, availableSeats(1)).reservationId();
        reservationService.cancelReservation(id, me);
        LocalDateTime firstCancelledAt = cancelledAt(id);

        assertDoesNotThrow(() -> reservationService.cancelReservation(id, me));
        assertThat(cancelledAt(id)).as("취소 시각이 덮어써지지 않음").isEqualTo(firstCancelledAt);
    }

    @Test
    @DisplayName("남의 예매는 취소할 수 없고 아무것도 바뀌지 않는다")
    void cancelForbidden() {
        String seat = availableSeats(1).get(0);
        Long id = holdService.hold(scheduleId, me, List.of(seat)).reservationId();

        BusinessException e = assertThrows(BusinessException.class,
                () -> reservationService.cancelReservation(id, other));
        assertThat(e.getErrorCode()).isEqualTo(ErrorCode.FORBIDDEN);

        assertThat(reservationStatus(id)).isEqualTo("PENDING");
        assertThat(seatHolder(seat)).isEqualTo(me);
    }

    @Test
    @DisplayName("만료된 예매의 좌석을 남이 잡은 뒤 내가 그 예매를 취소해도, 남의 좌석은 풀리지 않는다")
    void cancelExpiredAfterOtherTookSeat() {
        String seat = availableSeats(1).get(0);
        Long mine = holdService.hold(scheduleId, me, List.of(seat)).reservationId();
        expire(mine);

        Long others = holdService.hold(scheduleId, other, List.of(seat)).reservationId();   // 만료됐으니 남이 잡을 수 있음

        reservationService.cancelReservation(mine, me);

        assertThat(reservationStatus(mine)).isEqualTo("CANCELLED");
        assertThat(seatStatus(seat)).as("남의 선점은 그대로").isEqualTo("HELD");
        assertThat(seatHolder(seat)).isEqualTo(other);
        assertThat(reservationService.getReservationInfo(others, other).status()).isEqualTo("PENDING");
    }

    @Test
    @DisplayName("만료된 예매의 좌석을 내가 새 예매로 다시 잡은 뒤 옛 예매를 취소해도, 새 예매 좌석은 풀리지 않는다")
    void cancelExpiredAfterIRetookSeat() {
        String seat = availableSeats(1).get(0);
        Long oldOne = holdService.hold(scheduleId, me, List.of(seat)).reservationId();
        expire(oldOne);

        HoldResponse newOne = holdService.hold(scheduleId, me, List.of(seat));

        reservationService.cancelReservation(oldOne, me);

        assertThat(reservationStatus(oldOne)).isEqualTo("CANCELLED");
        assertThat(seatStatus(seat)).as("새 예매의 선점은 그대로").isEqualTo("HELD");
        assertThat(seatHeldUntil(seat)).isEqualTo(newOne.heldUntil());
        assertThat(reservationService.getReservationInfo(newOne.reservationId(), me).status()).isEqualTo("PENDING");
    }

    // ==================================================================
    // 도우미
    // ==================================================================

    private Long createMember(String email) {
        jdbc.update("INSERT INTO member (email, password_hash, name) VALUES (?, ?, ?)",
                email, "not-a-real-hash", "예매테스트");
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

    /** 결제 API 대신 DB를 결제 완료 상태로 바꾼다 (결제확정 SQL과 같은 결과) */
    private void markPaid(Long reservationId) {
        jdbc.update("""
                UPDATE schedule_seat ss
                  JOIN reservation_seat rs ON rs.schedule_seat_id = ss.schedule_seat_id
                   SET ss.status = 'SOLD', ss.held_until = NULL
                 WHERE rs.reservation_id = ? AND ss.status = 'HELD'""", reservationId);
        jdbc.update("UPDATE reservation SET status = 'CONFIRMED', confirmed_at = NOW() WHERE reservation_id = ?",
                reservationId);
    }

    private String reservationStatus(Long id) {
        return jdbc.queryForObject("SELECT status FROM reservation WHERE reservation_id = ?", String.class, id);
    }

    private LocalDateTime cancelledAt(Long id) {
        return jdbc.queryForObject("SELECT cancelled_at FROM reservation WHERE reservation_id = ?",
                LocalDateTime.class, id);
    }

    private String seatStatus(String code) {
        return jdbc.queryForObject("""
                SELECT ss.status FROM schedule_seat ss JOIN seat s ON s.seat_id = ss.seat_id
                 WHERE ss.schedule_id = ? AND s.seat_code = ?""", String.class, scheduleId, code);
    }

    private Long seatHolder(String code) {
        return jdbc.queryForObject("""
                SELECT ss.held_by FROM schedule_seat ss JOIN seat s ON s.seat_id = ss.seat_id
                 WHERE ss.schedule_id = ? AND s.seat_code = ?""", Long.class, scheduleId, code);
    }

    private LocalDateTime seatHeldUntil(String code) {
        return jdbc.queryForObject("""
                SELECT ss.held_until FROM schedule_seat ss JOIN seat s ON s.seat_id = ss.seat_id
                 WHERE ss.schedule_id = ? AND s.seat_code = ?""", LocalDateTime.class, scheduleId, code);
    }

    /** 테스트 회원의 예매 좌석 → 예매 → 좌석 선점 → 회원 순서로 지운다 (FK 순서) */
    private void cleanUp() {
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
