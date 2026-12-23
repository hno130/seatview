package com.ssafy.seatview.booking.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.IntFunction;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

import com.ssafy.seatview.booking.dto.HoldResponse;
import com.ssafy.seatview.common.exception.BusinessException;
import com.ssafy.seatview.common.exception.ErrorCode;

/**
 * 좌석 선점 + 예매(PENDING) 생성 테스트.
 *
 * - 로컬 DB(application-local.yml)를 그대로 쓴다.
 * - 시작할 때 테스트용 회원(cc-test-*)을 만들고, 끝나면 그 회원들의 예매를 지우고 좌석을 풀고 회원을 지운다.
 * - 요청마다 트랜잭션이 따로 열려야 동시 상황이 재현되므로, 이 클래스에는 @Transactional을 붙이지 않는다.
 */
@SpringBootTest
class HoldServiceConcurrencyTest {

    private static final String EMAIL_PREFIX = "cc-test-";
    private static final String EMAIL_LIKE = EMAIL_PREFIX + "%";
    private static final int THREADS = 20;

    @Autowired
    HoldService holdService;

    @Autowired
    JdbcTemplate jdbc;

    Long scheduleId;
    List<Long> memberIds;

    @BeforeEach
    void setUp() {
        cleanUp(); // 이전 실행이 중간에 멈춰서 남은 데이터가 있으면 정리

        List<Long> schedules = jdbc.queryForList("""
                SELECT schedule_id FROM schedule
                 WHERE booking_open_at <= NOW() AND start_at > NOW()
                 ORDER BY schedule_id LIMIT 1""", Long.class);
        assertThat(schedules).as("예매 가능한 회차가 없음 (booking_open_at, start_at 확인)").isNotEmpty();
        scheduleId = schedules.get(0);

        for (int i = 0; i < THREADS; i++) {
            jdbc.update("INSERT INTO member (email, password_hash, name) VALUES (?, ?, ?)",
                    EMAIL_PREFIX + i + "@test.local", "not-a-real-hash", "테스트" + i);
        }
        memberIds = jdbc.queryForList(
                "SELECT member_id FROM member WHERE email LIKE ? ORDER BY member_id", Long.class, EMAIL_LIKE);
    }

    @AfterEach
    void tearDown() {
        cleanUp();
    }

    // ==================================================================
    // A. 예매 생성
    // ==================================================================

    @Test
    @DisplayName("예매하면 좌석이 HELD가 되고 PENDING 예매와 예매 좌석이 만들어진다")
    void createsPendingReservation() {
        List<String> seats = availableSeats(2);
        Long member = memberIds.get(0);

        HoldResponse res = holdService.hold(scheduleId, member, seats);

        // 응답
        assertThat(res.reservationId()).isNotNull();
        assertThat(res.seatCodes()).containsExactlyInAnyOrderElementsOf(seats);

        // reservation 한 행
        Map<String, Object> r = jdbc.queryForMap("""
                SELECT member_id, schedule_id, status, total_price
                  FROM reservation WHERE reservation_id = ?""", res.reservationId());
        assertThat(((Number) r.get("member_id")).longValue()).isEqualTo(member);
        assertThat(((Number) r.get("schedule_id")).longValue()).isEqualTo(scheduleId);
        assertThat(r.get("status")).isEqualTo("PENDING");

        int expectedTotal = jdbc.queryForObject("""
                SELECT SUM(pg.price) FROM schedule_seat ss
                  JOIN seat s         ON s.seat_id = ss.seat_id
                  JOIN price_grade pg ON pg.grade_id = ss.grade_id
                 WHERE ss.schedule_id = ? AND s.seat_code IN (?, ?)""",
                Integer.class, scheduleId, seats.get(0), seats.get(1));
        assertThat(((Number) r.get("total_price")).intValue()).as("총액 = 좌석 가격 합").isEqualTo(expectedTotal);
        assertThat(res.totalPrice()).isEqualTo(expectedTotal);

        LocalDateTime expiresAt = jdbc.queryForObject(
                "SELECT expires_at FROM reservation WHERE reservation_id = ?", LocalDateTime.class, res.reservationId());
        assertThat(expiresAt).as("expires_at = 응답의 heldUntil").isEqualTo(res.heldUntil());

        // reservation_seat 두 행
        List<String> resvSeatCodes = jdbc.queryForList("""
                SELECT s.seat_code FROM reservation_seat rs
                  JOIN schedule_seat ss ON ss.schedule_seat_id = rs.schedule_seat_id
                  JOIN seat s           ON s.seat_id = ss.seat_id
                 WHERE rs.reservation_id = ?
                 ORDER BY s.seat_code""", String.class, res.reservationId());
        assertThat(resvSeatCodes).containsExactlyElementsOf(seats);

        // schedule_seat: 두 좌석 모두 내 HELD, held_until = expires_at
        List<Map<String, Object>> seatRows = jdbc.queryForList("""
                SELECT ss.status, ss.held_by, ss.held_until FROM schedule_seat ss
                  JOIN seat s ON s.seat_id = ss.seat_id
                 WHERE ss.schedule_id = ? AND s.seat_code IN (?, ?)""",
                scheduleId, seats.get(0), seats.get(1));
        assertThat(seatRows).hasSize(2).allSatisfy(row -> {
            assertThat(row.get("status")).isEqualTo("HELD");
            assertThat(((Number) row.get("held_by")).longValue()).isEqualTo(member);
        });
    }

    @Test
    @DisplayName("같은 회차에서 두 번 예매하면 예매가 두 건 생기고 첫 번째 좌석은 풀리지 않는다")
    void twoBookingsSameSchedule() {
        List<String> seats = availableSeats(2);
        Long member = memberIds.get(0);

        HoldResponse first = holdService.hold(scheduleId, member, List.of(seats.get(0)));
        HoldResponse second = holdService.hold(scheduleId, member, List.of(seats.get(1)));

        assertThat(second.reservationId()).isNotEqualTo(first.reservationId());
        assertThat(countTestReservations()).isEqualTo(2);
        assertThat(seatStatus(seats.get(0))).as("첫 번째 예매 좌석은 그대로 HELD").isEqualTo("HELD");
        assertThat(seatStatus(seats.get(1))).isEqualTo("HELD");
    }

    @Test
    @DisplayName("요청한 좌석 중 하나라도 못 잡으면 나머지도 안 잡히고 예매도 안 생긴다")
    void allOrNothing() {
        List<String> seats = availableSeats(2);
        String a = seats.get(0);
        String b = seats.get(1);

        holdService.hold(scheduleId, memberIds.get(0), List.of(b)); // b를 먼저 잡아 둠

        BusinessException e = assertThrows(BusinessException.class,
                () -> holdService.hold(scheduleId, memberIds.get(1), List.of(a, b)));
        assertThat(e.getErrorCode()).isEqualTo(ErrorCode.SEAT_UNAVAILABLE);
        assertThat(e.getSeatCodes()).as("못 잡은 좌석 목록").containsExactly(b);

        assertThat(seatStatus(a)).as("a는 롤백되어 빈자리").isEqualTo("AVAILABLE");
        assertThat(countReservationsOf(memberIds.get(1))).as("실패한 사람의 예매는 없음").isZero();
    }

    @Test
    @DisplayName("누적 4석을 넘으면 HOLD_LIMIT_EXCEEDED이고 예매가 늘지 않는다")
    void limitExceeded() {
        List<String> seats = availableSeats(5);
        Long member = memberIds.get(0);

        holdService.hold(scheduleId, member, seats.subList(0, 4)); // 4석

        BusinessException e = assertThrows(BusinessException.class,
                () -> holdService.hold(scheduleId, member, List.of(seats.get(4))));
        assertThat(e.getErrorCode()).isEqualTo(ErrorCode.HOLD_LIMIT_EXCEEDED);

        assertThat(countReservationsOf(member)).isEqualTo(1);
        assertThat(seatStatus(seats.get(4))).isEqualTo("AVAILABLE");
    }

    // ==================================================================
    // B. 동시성
    // ==================================================================

    @Test
    @DisplayName("같은 좌석에 20명이 동시에 예매하면 1명만 성공하고 예매도 1건만 생긴다")
    void sameSeat() throws Exception {
        String seat = availableSeats(1).get(0);

        Result r = runAtOnce(THREADS, i -> List.of(seat));

        assertThat(r.unexpected).as("예상 못 한 예외").isEmpty();
        assertThat(r.success.get()).as("성공 수").isEqualTo(1);
        assertThat(r.unavailable.get()).as("SEAT_UNAVAILABLE 수").isEqualTo(THREADS - 1);
        assertThat(countTestReservations()).as("만들어진 예매 수").isEqualTo(1);
    }

    @Test
    @DisplayName("두 좌석을 반대 순서로 동시에 예매해도 500 없이 한 명만 두 좌석을 모두 잡는다")
    void reverseOrder() throws Exception {
        List<String> seats = availableSeats(2);
        String a = seats.get(0);
        String b = seats.get(1);
        int rounds = 10;

        for (int round = 1; round <= rounds; round++) {
            Result r = runAtOnce(10, i -> i % 2 == 0 ? List.of(a, b) : List.of(b, a));

            assertThat(r.unexpected).as("%d회차: 예상 못 한 예외 (데드락이 500으로 새는지 확인)", round).isEmpty();
            assertThat(r.success.get()).as("%d회차: 성공 수", round).isEqualTo(1);

            List<Long> holders = jdbc.queryForList("""
                    SELECT DISTINCT ss.held_by FROM schedule_seat ss JOIN seat s ON s.seat_id = ss.seat_id
                     WHERE ss.schedule_id = ? AND s.seat_code IN (?, ?) AND ss.status = 'HELD'""",
                    Long.class, scheduleId, a, b);
            assertThat(holders).as("%d회차: 두 좌석의 주인은 한 명", round).hasSize(1);

            releaseTestHolds(); // 다음 회차를 위해 좌석만 풀기 (예매 행은 남겨 둠)
        }
        assertThat(countTestReservations()).as("회차마다 예매 1건").isEqualTo(rounds);
    }

    // ==================================================================
    // C. 같은 회원의 동시 선점 (회원 단위 4석 제한)
    //    잠금 없이 보유 수를 먼저 세면 두 요청이 모두 0석으로 읽고 둘 다 잡을 수 있다.
    //    타이밍에 따라 재현이 갈리므로 여러 번 반복한다.
    // ==================================================================

    @RepeatedTest(5)
    @DisplayName("같은 회원이 서로 다른 4석 요청 2개를 동시에 보내면 1개만 성공하고 최종 4석이다")
    void sameMemberTwoRequestsOfFour() throws Exception {
        List<String> seats = availableSeats(8);
        Long member = memberIds.get(0);

        Result r = runAtOnce(2, i -> member,
                i -> i == 0 ? List.copyOf(seats.subList(0, 4)) : List.copyOf(seats.subList(4, 8)));

        assertThat(r.unexpected).as("예상 못 한 예외").isEmpty();
        assertThat(r.success.get()).as("성공 수").isEqualTo(1);
        assertThat(r.limitExceeded.get()).as("HOLD_LIMIT_EXCEEDED 수").isEqualTo(1);
        assertThat(countHeldBy(member)).as("최종 선점 좌석 수").isEqualTo(4);
        assertThat(countReservationsOf(member)).as("만들어진 예매 수").isEqualTo(1);
    }

    @RepeatedTest(5)
    @DisplayName("같은 회원이 3석을 가진 상태에서 1석 요청 2개를 동시에 보내면 1개만 성공하고 최종 4석이다")
    void sameMemberAddOneTwiceWithThree() throws Exception {
        List<String> seats = availableSeats(5);
        Long member = memberIds.get(0);
        holdService.hold(scheduleId, member, List.copyOf(seats.subList(0, 3))); // 먼저 3석

        Result r = runAtOnce(2, i -> member, i -> List.of(seats.get(3 + i)));

        assertThat(r.unexpected).as("예상 못 한 예외").isEmpty();
        assertThat(r.success.get()).as("성공 수").isEqualTo(1);
        assertThat(r.limitExceeded.get()).as("HOLD_LIMIT_EXCEEDED 수").isEqualTo(1);
        assertThat(countHeldBy(member)).as("최종 선점 좌석 수").isEqualTo(4);
        assertThat(countReservationsOf(member)).as("만들어진 예매 수 (3석 1건 + 1석 1건)").isEqualTo(2);
    }

    @RepeatedTest(5)
    @DisplayName("같은 회원이 1석 요청 6개를 동시에 보내면 4개만 성공하고 최종 4석이다")
    void sameMemberSixSingleRequests() throws Exception {
        List<String> seats = availableSeats(6);
        Long member = memberIds.get(0);

        Result r = runAtOnce(6, i -> member, i -> List.of(seats.get(i)));

        assertThat(r.unexpected).as("예상 못 한 예외").isEmpty();
        assertThat(r.success.get()).as("성공 수").isEqualTo(4);
        assertThat(r.limitExceeded.get()).as("HOLD_LIMIT_EXCEEDED 수").isEqualTo(2);
        assertThat(countHeldBy(member)).as("최종 선점 좌석 수").isEqualTo(4);
        assertThat(countReservationsOf(member)).as("만들어진 예매 수").isEqualTo(4);
    }

    // ==================================================================
    // 도우미
    // ==================================================================

    /** 요청을 스레드마다 하나씩 만들어 동시에 출발시키고 결과를 센다 (스레드마다 다른 회원) */
    private Result runAtOnce(int threads, IntFunction<List<String>> seatsFor) throws InterruptedException {
        return runAtOnce(threads, memberIds::get, seatsFor);
    }

    /** memberFor로 요청마다 회원을 고른다. 같은 회원을 여러 스레드에 줄 수 있다 */
    private Result runAtOnce(int threads, IntFunction<Long> memberFor, IntFunction<List<String>> seatsFor)
            throws InterruptedException {
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch start = new CountDownLatch(1);
        CountDownLatch done = new CountDownLatch(threads);
        Result result = new Result();

        for (int i = 0; i < threads; i++) {
            Long memberId = memberFor.apply(i);
            List<String> seats = seatsFor.apply(i);
            pool.submit(() -> {
                ready.countDown();
                try {
                    start.await();
                    holdService.hold(scheduleId, memberId, seats);
                    result.success.incrementAndGet();
                } catch (BusinessException e) {
                    if (e.getErrorCode() == ErrorCode.SEAT_UNAVAILABLE) {
                        result.unavailable.incrementAndGet();
                    } else if (e.getErrorCode() == ErrorCode.HOLD_LIMIT_EXCEEDED) {
                        result.limitExceeded.incrementAndGet();
                    } else {
                        result.unexpected.add(e);
                    }
                } catch (Throwable t) {
                    result.unexpected.add(t);
                } finally {
                    done.countDown();
                }
            });
        }

        ready.await();     // 모든 스레드가 출발선에 설 때까지
        start.countDown(); // 동시에 출발
        boolean finished = done.await(30, TimeUnit.SECONDS);
        pool.shutdownNow();

        assertThat(finished).as("30초 안에 끝나지 않음 (잠금 대기 의심)").isTrue();
        result.unexpected.forEach(Throwable::printStackTrace);
        return result;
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

    private String seatStatus(String seatCode) {
        return jdbc.queryForObject("""
                SELECT ss.status FROM schedule_seat ss JOIN seat s ON s.seat_id = ss.seat_id
                 WHERE ss.schedule_id = ? AND s.seat_code = ?""", String.class, scheduleId, seatCode);
    }

    /** 이 회차에서 회원이 잡고 있는(HELD) 좌석 수 */
    private int countHeldBy(Long memberId) {
        return jdbc.queryForObject("""
                SELECT COUNT(*) FROM schedule_seat
                 WHERE schedule_id = ? AND held_by = ? AND status = 'HELD'""", Integer.class, scheduleId, memberId);
    }

    private int countReservationsOf(Long memberId) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM reservation WHERE member_id = ?", Integer.class, memberId);
    }

    private int countTestReservations() {
        return jdbc.queryForObject("""
                SELECT COUNT(*) FROM reservation r JOIN member m ON m.member_id = r.member_id
                 WHERE m.email LIKE ?""", Integer.class, EMAIL_LIKE);
    }

    /** 테스트 회원이 잡은 좌석을 빈자리로 되돌린다 */
    private void releaseTestHolds() {
        jdbc.update("""
                UPDATE schedule_seat
                   SET status = 'AVAILABLE', held_by = NULL, held_until = NULL
                 WHERE held_by IN (SELECT member_id FROM member WHERE email LIKE ?)""", EMAIL_LIKE);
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
        releaseTestHolds();
        jdbc.update("DELETE FROM member WHERE email LIKE ?", EMAIL_LIKE);
    }

    static class Result {
        final AtomicInteger success = new AtomicInteger();
        final AtomicInteger unavailable = new AtomicInteger();
        final AtomicInteger limitExceeded = new AtomicInteger();
        final List<Throwable> unexpected = Collections.synchronizedList(new ArrayList<>());
    }
}
