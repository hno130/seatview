package com.ssafy.seatview.auth.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.time.LocalDateTime;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

import com.ssafy.seatview.auth.dto.LoginRequest;
import com.ssafy.seatview.auth.dto.MemberResponse;
import com.ssafy.seatview.auth.dto.MemberUpdateRequest;
import com.ssafy.seatview.auth.dto.SignupRequest;
import com.ssafy.seatview.common.exception.BusinessException;
import com.ssafy.seatview.common.exception.ErrorCode;

/**
 * 내 정보 조회, 수정, 탈퇴 테스트.
 * 로컬 DB를 쓴다. 테스트 회원(mb-test@test.local)과 그 예매만 만들고, 끝나면 지운다.
 */
@SpringBootTest
class MemberServiceTest {

	private static final String EMAIL = "mb-test@test.local";
	private static final String PASSWORD = "password1";

	@Autowired MemberService memberService;
	@Autowired AuthService authService;
	@Autowired JdbcTemplate jdbc;

	Long me;

	@BeforeEach
	void setUp() {
		deleteByEmail();
		me = signup();
	}

	@AfterEach
	void tearDown() {
		deleteById(me);     // 탈퇴하면 이메일이 바뀌므로 번호로 지운다
		deleteByEmail();    // 재가입 테스트가 만든 회원
	}

	@Test
	@DisplayName("내 정보를 조회한다")
	void getMyInfo() {
		assertThat(memberService.getMyInfo(me)).isEqualTo(new MemberResponse(me, EMAIL, "테스트"));
	}

	@Test
	@DisplayName("이름만 바꾸면 비밀번호는 그대로다")
	void updateName() {
		MemberResponse res = memberService.update(me, updateRequest(" 새이름 ", null, null));

		assertThat(res.name()).isEqualTo("새이름");
		assertThat(memberService.getMyInfo(me).name()).isEqualTo("새이름");
		login(PASSWORD);
	}

	@Test
	@DisplayName("비밀번호를 바꾸면 새 비밀번호로만 로그인된다")
	void updatePassword() {
		memberService.update(me, updateRequest(null, PASSWORD, "newpassword1"));

		login("newpassword1");
		assertError(ErrorCode.LOGIN_FAILED, () -> login(PASSWORD));
		assertThat(memberService.getMyInfo(me).name()).isEqualTo("테스트");
	}

	@Test
	@DisplayName("현재 비밀번호가 틀리거나 없으면 아무것도 바뀌지 않는다")
	void updateWithWrongPassword() {
		assertError(ErrorCode.LOGIN_FAILED,
				() -> memberService.update(me, updateRequest("새이름", "wrong-password", "newpassword1")));
		assertError(ErrorCode.LOGIN_FAILED,
				() -> memberService.update(me, updateRequest("새이름", null, "newpassword1")));

		assertThat(memberService.getMyInfo(me).name()).isEqualTo("테스트");
		login(PASSWORD);
	}

	@Test
	@DisplayName("바꿀 값이 없으면 INVALID_REQUEST")
	void updateNothing() {
		assertError(ErrorCode.INVALID_REQUEST, () -> memberService.update(me, updateRequest(null, null, null)));
	}

	@Test
	@DisplayName("탈퇴하면 개인정보가 지워지고, 조회와 로그인이 막히고, 같은 이메일로 다시 가입할 수 있다")
	void withdraw() {
		memberService.withdraw(me, PASSWORD);

		assertThat(jdbc.queryForObject("SELECT email FROM member WHERE member_id = ?", String.class, me))
				.isEqualTo("withdrawn-" + me + "@deleted.invalid");
		assertThat(jdbc.queryForObject("SELECT name FROM member WHERE member_id = ?", String.class, me))
				.isEqualTo("탈퇴회원");
		assertError(ErrorCode.UNAUTHORIZED, () -> memberService.getMyInfo(me));
		assertError(ErrorCode.UNAUTHORIZED, () -> memberService.withdraw(me, PASSWORD));
		assertError(ErrorCode.LOGIN_FAILED, () -> login(PASSWORD));

		assertThat(signup()).isNotEqualTo(me);
	}

	@Test
	@DisplayName("비밀번호가 틀리면 탈퇴되지 않는다")
	void withdrawWithWrongPassword() {
		assertError(ErrorCode.LOGIN_FAILED, () -> memberService.withdraw(me, "wrong-password"));

		assertThat(memberService.getMyInfo(me).email()).isEqualTo(EMAIL);
	}

	@Test
	@DisplayName("결제 대기 중인 예매가 있으면 탈퇴할 수 없다")
	void withdrawWithPending() {
		insertReservation(futureSchedule(), "PENDING", LocalDateTime.now().plusMinutes(5));

		assertError(ErrorCode.ACTIVE_RESERVATION_EXISTS, () -> memberService.withdraw(me, PASSWORD));
		assertThat(memberService.getMyInfo(me).email()).isEqualTo(EMAIL);
	}

	@Test
	@DisplayName("시작 전 공연의 확정 예매가 있으면 탈퇴할 수 없다")
	void withdrawWithConfirmed() {
		insertReservation(futureSchedule(), "CONFIRMED", LocalDateTime.now().minusMinutes(5));

		assertError(ErrorCode.ACTIVE_RESERVATION_EXISTS, () -> memberService.withdraw(me, PASSWORD));
	}

	@Test
	@DisplayName("취소됐거나 마감이 지난 예매만 있으면 탈퇴되고, 예매 기록은 남는다")
	void withdrawKeepsHistory() {
		Long scheduleId = futureSchedule();
		insertReservation(scheduleId, "CANCELLED", LocalDateTime.now().minusMinutes(5));
		insertReservation(scheduleId, "PENDING", LocalDateTime.now().minusMinutes(5));

		memberService.withdraw(me, PASSWORD);

		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM reservation WHERE member_id = ?", Integer.class, me))
				.isEqualTo(2);
	}

	// ==================================================================
	// 도우미
	// ==================================================================

	private void assertError(ErrorCode expected, Runnable action) {
		BusinessException e = assertThrows(BusinessException.class, action::run);
		assertThat(e.getErrorCode()).isEqualTo(expected);
	}

	private Long signup() {
		SignupRequest req = new SignupRequest();
		req.setEmail(EMAIL);
		req.setName("테스트");
		req.setPassword(PASSWORD);
		return authService.signup(req).member().memberId();
	}

	private void login(String password) {
		LoginRequest req = new LoginRequest();
		req.setEmail(EMAIL);
		req.setPassword(password);
		authService.login(req);
	}

	private MemberUpdateRequest updateRequest(String name, String currentPassword, String newPassword) {
		MemberUpdateRequest req = new MemberUpdateRequest();
		req.setName(name);
		req.setCurrentPassword(currentPassword);
		req.setNewPassword(newPassword);
		return req;
	}

	private Long futureSchedule() {
		return jdbc.queryForObject(
				"SELECT schedule_id FROM schedule WHERE start_at > NOW() ORDER BY schedule_id LIMIT 1", Long.class);
	}

	/** 좌석은 건드리지 않고 예매 행만 만든다 */
	private void insertReservation(Long scheduleId, String status, LocalDateTime expiresAt) {
		jdbc.update("""
				INSERT INTO reservation (member_id, schedule_id, status, total_price, reserved_at, expires_at)
				VALUES (?, ?, ?, 1000, NOW(), ?)""", me, scheduleId, status, expiresAt);
	}

	private void deleteById(Long memberId) {
		jdbc.update("DELETE FROM reservation WHERE member_id = ?", memberId);
		jdbc.update("DELETE FROM member WHERE member_id = ?", memberId);
	}

	private void deleteByEmail() {
		jdbc.queryForList("SELECT member_id FROM member WHERE email = ?", Long.class, EMAIL).forEach(this::deleteById);
	}
}
