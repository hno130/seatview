package com.ssafy.seatview.domain;

import java.time.LocalDateTime;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;

/** schedule_seat 테이블 한 행 (회차별 좌석) */
@Getter
@Setter
@NoArgsConstructor
@ToString
public class ScheduleSeat {

    private Long scheduleSeatId;
    private Long scheduleId;
    private Long seatId;
    /** 이 회차에서 이 자리의 가격 등급 */
    private Long gradeId;
    /** AVAILABLE, HELD, SOLD */
    private String status;
    /** 선점한 회원. 선점 중이 아니면 null */
    private Long heldBy;
    /** 선점이 끝나는 시각. 선점 중이 아니면 null */
    private LocalDateTime heldUntil;
}
