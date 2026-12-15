package com.ssafy.seatview.booking.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.IntFunction;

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
 * 좌석 선점 동시성 테스트.
 *
 * - 로컬 DB(application-local.yml)를 그대로 쓴다.
 * - 시작할 때 테스트용 회원(cc-test-*)을 만들고, 끝나면 그 회원들이 잡은 좌석을 풀고 회원을 지운다.
 * - 요청마다 트랜잭션이 따로 열려야 동시 상황이 재현되므로, 이 클래스에는 @Transactional을 붙이지 않는다.
 */
@SpringBootTest
class HoldServiceConcurrencyTest {

    private static final String EMAIL_PREFIX = "cc-test-";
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
                    EMAIL_PREFIX + i + "@test.local", "not-a-real-hash", "동시성" + i);
        }
        memberIds = jdbc.queryForList(
                "SELECT member_id FROM member WHERE email LIKE ? ORDER BY member_id",
                Long.class, EMAIL_PREFIX + "%");
    }

    @AfterEach
    void tearDown() {
        cleanUp();
    }

    // ------------------------------------------------------------------
    // 1. 같은 좌석 20명 동시 요청
    // ------------------------------------------------------------------
    @Test
    @DisplayName("같은 좌석에 20명이 동시에 선점하면 1명만 성공한다")
    void sameSeat() throws Exception {
        String seat = availableSeats(1).get(0);

        Result r = runAtOnce(THREADS, i -> List.of(seat));

        assertThat(r.unexpected).as("예상 못 한 예외").isEmpty();
        assertThat(r.success.get()).as("성공 수").isEqualTo(1);
        assertThat(r.unavailable.get()).as("SEAT_UNAVAILABLE 수").isEqualTo(THREADS - 1);

        Long heldBy = jdbc.queryForObject("""
                SELECT ss.held_by FROM schedule_seat ss JOIN seat s ON s.seat_id = ss.seat_id
                 WHERE ss.schedule_id = ? AND s.seat_code = ? AND ss.status = 'HELD'""",
                Long.class, scheduleId, seat);
        assertThat(memberIds).as("좌석 주인은 테스트 회원 중 한 명").contains(heldBy);
    }

    // ------------------------------------------------------------------
    // 2. 두 좌석을 반대 순서로 동시 요청 (데드락 상황)
    // ------------------------------------------------------------------
    @Test
    @DisplayName("두 좌석을 서로 반대 순서로 동시에 요청해도 500 없이 한 명만 두 좌석을 모두 잡는다")
    void reverseOrder() throws Exception {
        List<String> seats = availableSeats(2);
        String a = seats.get(0);
        String b = seats.get(1);

        for (int round = 1; round <= 10; round++) {
            Result r = runAtOnce(10, i -> i % 2 == 0 ? List.of(a, b) : List.of(b, a));

            assertThat(r.unexpected).as("%d회차: 예상 못 한 예외 (데드락이 500으로 새는지 확인)", round).isEmpty();
            assertThat(r.success.get()).as("%d회차: 성공 수", round).isEqualTo(1);

            List<Long> holders = jdbc.queryForList("""
                    SELECT DISTINCT ss.held_by FROM schedule_seat ss JOIN seat s ON s.seat_id = ss.seat_id
                     WHERE ss.schedule_id = ? AND s.seat_code IN (?, ?) AND ss.status = 'HELD'""",
                    Long.class, scheduleId, a, b);
            assertThat(holders).as("%d회차: 두 좌석의 주인은 한 명이어야 함", round).hasSize(1);

            releaseTestHolds(); // 다음 회차를 위해 좌석만 풀기
        }
    }

    // ------------------------------------------------------------------
    // 3. 전부 아니면 전부 (롤백 확인)
    // ------------------------------------------------------------------
    @Test
    @DisplayName("요청한 좌석 중 하나라도 못 잡으면 나머지도 잡히지 않는다")
    void allOrNothing() {
        List<String> seats = availableSeats(2);
        String a = seats.get(0);
        String b = seats.get(1);

        holdService.hold(scheduleId, memberIds.get(0), List.of(b)); // b를 먼저 잡아 둠

        BusinessException e = assertThrows(BusinessException.class,
                () -> holdService.hold(scheduleId, memberIds.get(1), List.of(a, b)));
        assertThat(e.getErrorCode()).isEqualTo(ErrorCode.SEAT_UNAVAILABLE);
        assertThat(e.getSeatCodes()).as("못 잡은 좌석 목록").containsExactly(b);

        String statusOfA = jdbc.queryForObject("""
                SELECT ss.status FROM schedule_seat ss JOIN seat s ON s.seat_id = ss.seat_id
                 WHERE ss.schedule_id = ? AND s.seat_code = ?""",
                String.class, scheduleId, a);
        assertThat(statusOfA).as("a는 롤백되어 빈자리여야 함").isEqualTo("AVAILABLE");
    }

    // ------------------------------------------------------------------
    // 도우미
    // ------------------------------------------------------------------

    /** 요청을 스레드마다 하나씩 만들어 동시에 출발시키고 결과를 센다 */
    private Result runAtOnce(int threads, IntFunction<List<String>> seatsFor) throws InterruptedException {
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch start = new CountDownLatch(1);
        CountDownLatch done = new CountDownLatch(threads);
        Result result = new Result();

        for (int i = 0; i < threads; i++) {
            Long memberId = memberIds.get(i);
            List<String> seats = seatsFor.apply(i);
            pool.submit(() -> {
                ready.countDown();
                try {
                    start.await(); // 모두 모일 때까지 대기
                    holdService.hold(scheduleId, memberId, seats);
                    result.success.incrementAndGet();
                } catch (BusinessException e) {
                    if (e.getErrorCode() == ErrorCode.SEAT_UNAVAILABLE) {
                        result.unavailable.incrementAndGet();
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
                 ORDER BY s.seat_code LIMIT ?""",
                String.class, scheduleId, count);
        assertThat(codes).as("빈 좌석이 부족함").hasSize(count);
        return codes;
    }

    /** 테스트 회원이 잡은 좌석을 빈자리로 되돌린다 */
    private void releaseTestHolds() {
        jdbc.update("""
                UPDATE schedule_seat
                   SET status = 'AVAILABLE', held_by = NULL, held_until = NULL
                 WHERE held_by IN (SELECT member_id FROM member WHERE email LIKE ?)""",
                EMAIL_PREFIX + "%");
    }

    /** 좌석을 풀고 테스트 회원을 지운다 (좌석이 회원을 참조하므로 이 순서) */
    private void cleanUp() {
        releaseTestHolds();
        jdbc.update("DELETE FROM member WHERE email LIKE ?", EMAIL_PREFIX + "%");
    }

    static class Result {
        final AtomicInteger success = new AtomicInteger();
        final AtomicInteger unavailable = new AtomicInteger();
        final List<Throwable> unexpected = Collections.synchronizedList(new ArrayList<>());
    }
}
