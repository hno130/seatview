package com.ssafy.seatview.auth.dao;

import org.apache.ibatis.annotations.Mapper;

import com.ssafy.seatview.domain.Member;

/** 로그인한 회원 본인의 정보 조회, 수정, 탈퇴. 가입과 로그인은 AuthDao */
@Mapper
public interface MemberDao {
	/** 회원 번호로 찾기. 없거나 탈퇴한 회원이면 null */
	Member findById(Long memberId);
	/** 회원 행을 잠그고 읽기 (수정, 탈퇴용). 없거나 탈퇴한 회원이면 null */
	Member findByIdForUpdate(Long memberId);
	/** 이름, 비밀번호 해시 저장 */
	int update(Member member);
	/** 아직 끝나지 않은 예매 수: 마감 전 PENDING + 시작 전 공연의 CONFIRMED */
	int countActiveReservations(Long memberId);
	/** 탈퇴: 이메일, 이름, 비밀번호를 지운다 (행은 남긴다) */
	int withdraw(Long memberId);
}
