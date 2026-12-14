package com.ssafy.seatview.booking.dto;

import com.ssafy.seatview.domain.Member;

/** 화면에 보내는 회원 정보. passwordHash는 넣지 않는다 */
public record MemberResponse(Long memberId, String email, String name) {

    public static MemberResponse from(Member m) {
        return new MemberResponse(m.getMemberId(), m.getEmail(), m.getName());
    }
}