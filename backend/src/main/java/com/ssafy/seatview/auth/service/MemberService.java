package com.ssafy.seatview.auth.service;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.seatview.auth.dao.MemberDao;
import com.ssafy.seatview.auth.dto.MemberResponse;
import com.ssafy.seatview.auth.dto.MemberUpdateRequest;
import com.ssafy.seatview.common.exception.BusinessException;
import com.ssafy.seatview.common.exception.ErrorCode;
import com.ssafy.seatview.domain.Member;

import lombok.RequiredArgsConstructor;

/** 로그인한 회원 본인의 정보 조회, 수정, 탈퇴 */
@Service
@RequiredArgsConstructor
public class MemberService {

	private final MemberDao mDao;
	private final PasswordEncoder encoder;

	@Transactional(readOnly = true)
	public MemberResponse getMyInfo(Long memberId) {
		return MemberResponse.from(requireMember(mDao.findById(memberId)));
	}

	/* 이름, 비밀번호 중 보낸 것만 바꾼다. 이메일은 로그인 아이디라서 바꾸지 않는다.
	 * 비밀번호를 바꿀 때는 현재 비밀번호를 확인한다.
	 */
	@Transactional
	public MemberResponse update(Long memberId, MemberUpdateRequest req) {
		if(req.getName() == null && req.getNewPassword() == null) {
			throw new BusinessException(ErrorCode.INVALID_REQUEST, "수정할 정보를 입력해 주세요");
		}

		Member member = requireMember(mDao.findByIdForUpdate(memberId));

		if(req.getNewPassword() != null) {
			checkPassword(req.getCurrentPassword(), member);
			member.setPasswordHash(encoder.encode(req.getNewPassword()));
		}
		if(req.getName() != null) {
			member.setName(req.getName().strip());
		}

		mDao.update(member);
		return MemberResponse.from(member);
	}

	/* 회원 탈퇴
	 * 1. 예매(reservation)가 회원을 참조하므로 회원 행은 지우지 않고 개인정보만 지운다. 예매, 결제 기록은 남는다.
	 * 2. 회원 행을 가장 먼저 잠근다. 선점(HoldService.hold)도 같은 행부터 잠그므로,
	 *    탈퇴와 선점이 동시에 와도 하나씩 처리되어 탈퇴한 회원의 예매가 새로 생기지 않는다.
	 * 3. 결제 대기 중이거나 아직 시작하지 않은 공연의 예매가 있으면 먼저 취소(환불)하게 한다.
	 */
	@Transactional
	public void withdraw(Long memberId, String password) {
		Member member = requireMember(mDao.findByIdForUpdate(memberId));
		checkPassword(password, member);

		if(mDao.countActiveReservations(memberId) > 0) {
			throw new BusinessException(ErrorCode.ACTIVE_RESERVATION_EXISTS);
		}

		mDao.withdraw(memberId);
	}

	/** 토큰은 유효하지만 이미 탈퇴한 회원이면 다시 로그인하게 한다 */
	private Member requireMember(Member member) {
		if(member == null) {
			throw new BusinessException(ErrorCode.UNAUTHORIZED);
		}
		return member;
	}

	private void checkPassword(String rawPassword, Member member) {
		if(rawPassword == null || !encoder.matches(rawPassword, member.getPasswordHash())) {
			throw new BusinessException(ErrorCode.LOGIN_FAILED, "현재 비밀번호가 일치하지 않아요");
		}
	}
}
