package com.ssafy.seatview.domain;

import java.time.LocalDateTime;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;

/** member 테이블 한 행 (회원) */
@Getter
@Setter
@NoArgsConstructor
@ToString
public class Member {

    private Long memberId;
    /** 로그인 아이디 */
    private String email;
    /** BCrypt 해시. 화면에 보내는 DTO에는 절대 넣지 않는다 */
    @ToString.Exclude
    private String passwordHash;
    private String name;
    private LocalDateTime createdAt;
}
