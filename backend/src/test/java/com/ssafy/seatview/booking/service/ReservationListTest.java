package com.ssafy.seatview.booking.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

import com.ssafy.seatview.booking.dto.ReservationResponse;
import com.ssafy.seatview.booking.dto.ReservedSeat;

/**
 * 내 예매 목록(ReservationService.getReservationList) 테스트.
 *
 * - 로컬 DB를 그대로 쓴다. 예매, 결제, 취소는 실제 서비스로 만든다.
 * - "만료"는 JdbcTemplate으로 마감 시각을 과거로 돌려서 만든다.
 * - 시작할 때 테스트 회원(list-test-*)을 만들고, 끝나면 그 회원의 예매, 좌석, 회원을 지운다.
 */
@SpringBootTest
class ReservationListTest {

    private static final String EMAIL_LIKE = "list-test-%";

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

        me = createMember("list-test-me@test.local");
        other = createMember("list-test-other@test.local");
    }

    @AfterEach
    void tearDown() {
        cleanUp();
    }

    @Test
    @DisplayName("예매가 없으면 빈 목록")
    void empty() {
        assertThat(reservationService.getReservationList(me)).isEmpty();
    }

    @Test
    @DisplayName("내 예매만 나오고 남의 예매는 나오지 않는다")
    void onlyMine() {
        List<String> seats = availableSeats(3);
        Long mine1 = holdService.hold(scheduleId, me, List.of(seats.get(0))).reservationId();
        Long mine2 = holdService.hold(scheduleId, me, List.of(seats.get(1))).reservationId();
        Long others = holdService.hold(scheduleId, other, List.of(seats.get(2))).reservationId();

        List<Long> ids = reservationService.getReservationList(me).stream()
                .map(ReservationResponse::reservationId).toList();

        assertThat(ids).containsExactlyInAnyOrder(mine1, mine2).doesNotContain(others);
    }

    @Test
    @DisplayName("최근 예매가 먼저 나온다")
    void newestFirst() {
        List<String> seats = availableSeats(2);
        Long older = holdService.hold(scheduleId, me, List.of(seats.get(0))).reservationId();
        Long newer = holdService.hold(scheduleId, me, List.of(seats.get(1))).reservationId();
        // 같은 초에 만들어졌을 수 있으니 첫 번째 예매 시각을 1분 앞으로 돌려 둔다
        jdbc.update("UPDATE reservation SET reserved_at = reserved_at - INTERVAL 1 MINUTE WHERE reservation_id = ?", older);

        List<Long> ids = reservationService.getReservationList(me).stream()
                .map(ReservationResponse::reservationId).toList();

        assertThat(ids).containsExactly(newer, older);
    }

    @Test
    @DisplayName("예매마다 상태(PENDING, EXPIRED, CONFIRMED, CANCELLED)와 자기 좌석, 금액이 맞게 나온다")
    void statusSeatsAndPrice() {
        List<String> seats = availableSeats(4);
        Long pending = holdService.hold(scheduleId, me, List.of(seats.get(0))).reservationId();
        Long expired = holdService.hold(scheduleId, me, List.of(seats.get(1))).reservationId();
        Long confirmed = holdService.hold(scheduleId, me, List.of(seats.get(2))).reservationId();
        Long cancelled = holdService.hold(scheduleId, me, List.of(seats.get(3))).reservationId();

        expire(expired);
        reservationService.pay(confirmed, me);
        reservationService.cancelReservation(cancelled, me);

        Map<Long, ReservationResponse> byId = reservationService.getReservationList(me).stream()
                .collect(Collectors.toMap(ReservationResponse::reservationId, Function.identity()));

        assertThat(byId).hasSize(4);
        assertThat(byId.get(pending).status()).isEqualTo("PENDING");
        assertThat(byId.get(expired).status()).as("마감이 지난 PENDING은 EXPIRED").isEqualTo("EXPIRED");
        assertThat(byId.get(confirmed).status()).isEqualTo("CONFIRMED");
        assertThat(byId.get(cancelled).status()).isEqualTo("CANCELLED");

        // 각 예매에는 자기가 잡은 좌석만 붙어 있어야 한다
        assertThat(seatCodes(byId.get(pending))).containsExactly(seats.get(0));
        assertThat(seatCodes(byId.get(expired))).containsExactly(seats.get(1));
        assertThat(seatCodes(byId.get(confirmed))).containsExactly(seats.get(2));
        assertThat(seatCodes(byId.get(cancelled))).containsExactly(seats.get(3));

        // 금액 = 그 예매 좌석 가격의 합, 공연 정보도 채워져 있음
        byId.values().forEach(r -> {
            int sum = r.seats().stream().mapToInt(ReservedSeat::getPrice).sum();
            assertThat(r.totalPrice()).as("예매 %d 금액", r.reservationId()).isEqualTo(sum);
            assertThat(r.performanceTitle()).isNotBlank();
            assertThat(r.venueName()).isNotBlank();
            assertThat(r.startAt()).isNotNull();
        });
    }

    // ==================================================================
    // 도우미
    // ==================================================================

    private List<String> seatCodes(ReservationResponse r) {
        return r.seats().stream().map(ReservedSeat::getSeatCode).toList();
    }

    private Long createMember(String email) {
        jdbc.update("INSERT INTO member (email, password_hash, name) VALUES (?, ?, ?)",
                email, "not-a-real-hash", "목록테스트");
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
