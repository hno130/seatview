package com.ssafy.seatview.booking.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

import com.ssafy.seatview.common.exception.BusinessException;
import com.ssafy.seatview.common.exception.ErrorCode;

/**
 * 결제(ReservationService.pay) 테스트.
 *
 * - 로컬 DB를 그대로 쓴다. 예매는 실제 HoldService로 만든다.
 * - "만료"는 JdbcTemplate으로 마감 시각을 과거로 돌려서 만든다.
 * - 시작할 때 테스트 회원(pay-test-*)을 만들고, 끝나면 그 회원의 예매, 좌석, 회원을 지운다.
 * - 동시 요청 테스트가 있으므로 이 클래스에는 @Transactional을 붙이지 않는다.
 */
@SpringBootTest
class ReservationPayTest {

    private static final String EMAIL_LIKE = "pay-test-%";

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

        me = createMember("pay-test-me@test.local");
        other = createMember("pay-test-other@test.local");
    }

    @AfterEach
    void tearDown() {
        cleanUp();
    }

    // ==================================================================
    // A. 결제 결과
    // ==================================================================

    @Test
    @DisplayName("결제하면 예매는 CONFIRMED, 좌석은 SOLD가 되고 held_until은 비워진다")
    void payPending() {
        List<String> seats = availableSeats(2);
        Long id = holdService.hold(scheduleId, me, seats).reservationId();

        reservationService.pay(id, me);

        assertThat(reservationStatus(id)).isEqualTo("CONFIRMED");
        assertThat(confirmedAt(id)).as("결제 시각 기록").isNotNull();
        for (String code : seats) {
            assertThat(seatStatus(code)).isEqualTo("SOLD");
            assertThat(seatHolder(code)).as("산 사람은 그대로 남김").isEqualTo(me);
            assertThat(seatHeldUntil(code)).as("판 좌석은 마감 시각을 비움").isNull();
        }
        assertThat(reservationService.getReservationInfo(id, me).status()).isEqualTo("CONFIRMED");
    }

    @Test
    @DisplayName("결제 마감이 지나면 HOLD_EXPIRED이고 아무것도 바뀌지 않는다")
    void payExpired() {
        String seat = availableSeats(1).get(0);
        Long id = holdService.hold(scheduleId, me, List.of(seat)).reservationId();
        expire(id);

        BusinessException e = assertThrows(BusinessException.class, () -> reservationService.pay(id, me));
        assertThat(e.getErrorCode()).isEqualTo(ErrorCode.HOLD_EXPIRED);

        assertThat(reservationStatus(id)).isEqualTo("PENDING");
        assertThat(confirmedAt(id)).isNull();
        assertThat(seatStatus(seat)).as("팔리지 않음").isEqualTo("HELD");
    }

    @Test
    @DisplayName("이미 결제한 예매를 다시 결제하면 ALREADY_PROCESSED")
    void payTwice() {
        Long id = holdService.hold(scheduleId, me, availableSeats(1)).reservationId();
        reservationService.pay(id, me);
        LocalDateTime firstConfirmedAt = confirmedAt(id);

        BusinessException e = assertThrows(BusinessException.class, () -> reservationService.pay(id, me));
        assertThat(e.getErrorCode()).isEqualTo(ErrorCode.ALREADY_PROCESSED);
        assertThat(confirmedAt(id)).as("결제 시각이 덮어써지지 않음").isEqualTo(firstConfirmedAt);
    }

    @Test
    @DisplayName("취소한 예매는 결제할 수 없다 (ALREADY_PROCESSED)")
    void payCancelled() {
        String seat = availableSeats(1).get(0);
        Long id = holdService.hold(scheduleId, me, List.of(seat)).reservationId();
        reservationService.cancelReservation(id, me);

        BusinessException e = assertThrows(BusinessException.class, () -> reservationService.pay(id, me));
        assertThat(e.getErrorCode()).isEqualTo(ErrorCode.ALREADY_PROCESSED);
        assertThat(reservationStatus(id)).isEqualTo("CANCELLED");
        assertThat(seatStatus(seat)).isEqualTo("AVAILABLE");
    }

    @Test
    @DisplayName("남의 예매는 FORBIDDEN, 없는 예매는 NOT_FOUND이고 아무것도 바뀌지 않는다")
    void payForbiddenAndNotFound() {
        String seat = availableSeats(1).get(0);
        Long id = holdService.hold(scheduleId, me, List.of(seat)).reservationId();

        BusinessException forbidden = assertThrows(BusinessException.class, () -> reservationService.pay(id, other));
        assertThat(forbidden.getErrorCode()).isEqualTo(ErrorCode.FORBIDDEN);
        assertThat(reservationStatus(id)).isEqualTo("PENDING");
        assertThat(seatStatus(seat)).isEqualTo("HELD");

        BusinessException notFound = assertThrows(BusinessException.class, () -> reservationService.pay(-1L, me));
        assertThat(notFound.getErrorCode()).isEqualTo(ErrorCode.NOT_FOUND);
    }

    @Test
    @DisplayName("한 회차에서 결제한 좌석까지 합쳐 4석을 넘으면 예매할 수 없다")
    void paidSeatsCountTowardLimit() {
        List<String> seats = availableSeats(5);
        Long id = holdService.hold(scheduleId, me, seats.subList(0, 4)).reservationId();
        reservationService.pay(id, me);

        BusinessException e = assertThrows(BusinessException.class,
                () -> holdService.hold(scheduleId, me, List.of(seats.get(4))));
        assertThat(e.getErrorCode()).isEqualTo(ErrorCode.HOLD_LIMIT_EXCEEDED);
    }

    // ==================================================================
    // B. 동시 요청 (findForUpdate 잠금 확인)
    // ==================================================================

    @Test
    @DisplayName("같은 예매를 동시에 두 번 결제하면 한 번만 성공하고 나머지는 ALREADY_PROCESSED")
    void concurrentDoublePay() throws Exception {
        String seat = availableSeats(1).get(0);
        Long id = holdService.hold(scheduleId, me, List.of(seat)).reservationId();

        List<Object> results = runTogether(
                () -> reservationService.pay(id, me),
                () -> reservationService.pay(id, me));

        assertThat(results).filteredOn("OK"::equals).hasSize(1);
        assertThat(results).filteredOn(ErrorCode.ALREADY_PROCESSED::equals).hasSize(1);
        assertThat(reservationStatus(id)).isEqualTo("CONFIRMED");
        assertThat(seatStatus(seat)).isEqualTo("SOLD");
    }

    @Test
    @DisplayName("결제와 취소가 동시에 와도 '취소됨 + 빈자리'로 맞게 끝난다 (10번 반복)")
    void concurrentPayAndCancel() throws Exception {
        String seat = availableSeats(1).get(0);

        for (int round = 1; round <= 10; round++) {
            Long id = holdService.hold(scheduleId, me, List.of(seat)).reservationId();

            List<Object> results = runTogether(
                    () -> reservationService.pay(id, me),
                    () -> reservationService.cancelReservation(id, me));

            // 결제가 먼저면 결제 성공 → 취소가 판매 취소, 취소가 먼저면 결제는 ALREADY_PROCESSED
            assertThat(results.get(0)).as("%d회차 결제 결과", round).isIn("OK", ErrorCode.ALREADY_PROCESSED);
            assertThat(results.get(1)).as("%d회차 취소 결과", round).isEqualTo("OK");

            // 어느 순서든 마지막 상태는 같아야 한다. "CANCELLED인데 좌석은 SOLD" 같은 어긋남이 없어야 함
            assertThat(reservationStatus(id)).as("%d회차 예매 상태", round).isEqualTo("CANCELLED");
            assertThat(seatStatus(seat)).as("%d회차 좌석 상태", round).isEqualTo("AVAILABLE");
        }
    }

    // ==================================================================
    // 도우미
    // ==================================================================

    /** 두 작업을 동시에 출발시키고 결과를 순서대로 돌려준다: 성공 "OK", 업무 예외는 ErrorCode, 그 밖은 예외 객체 */
    private List<Object> runTogether(Runnable first, Runnable second) throws InterruptedException {
        List<Runnable> tasks = List.of(first, second);
        Object[] results = new Object[tasks.size()];
        ExecutorService pool = Executors.newFixedThreadPool(tasks.size());
        CountDownLatch ready = new CountDownLatch(tasks.size());
        CountDownLatch start = new CountDownLatch(1);
        CountDownLatch done = new CountDownLatch(tasks.size());
        List<Throwable> unexpected = Collections.synchronizedList(new ArrayList<>());

        for (int i = 0; i < tasks.size(); i++) {
            int idx = i;
            pool.submit(() -> {
                ready.countDown();
                try {
                    start.await();
                    tasks.get(idx).run();
                    results[idx] = "OK";
                } catch (BusinessException e) {
                    results[idx] = e.getErrorCode();
                } catch (Throwable t) {
                    results[idx] = t;
                    unexpected.add(t);
                } finally {
                    done.countDown();
                }
            });
        }
        ready.await();
        start.countDown();
        boolean finished = done.await(30, TimeUnit.SECONDS);
        pool.shutdownNow();

        unexpected.forEach(Throwable::printStackTrace);
        assertThat(finished).as("30초 안에 끝나지 않음 (잠금 대기 의심)").isTrue();
        assertThat(unexpected).as("예상 못 한 예외 (콘솔 스택 트레이스 확인)").isEmpty();
        return List.of(results);
    }

    private Long createMember(String email) {
        jdbc.update("INSERT INTO member (email, password_hash, name) VALUES (?, ?, ?)",
                email, "not-a-real-hash", "결제테스트");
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

    /** 테스트 회원의 예매 좌석 → 예매 → 좌석 → 회원 순서로 지운다 (FK 순서) */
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
