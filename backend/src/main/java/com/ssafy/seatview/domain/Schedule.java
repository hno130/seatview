package com.ssafy.seatview.domain;

import java.time.LocalDateTime;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;

/** schedule 테이블 한 행 (회차) */
@Getter
@Setter
@NoArgsConstructor
@ToString
public class Schedule {

    private Long scheduleId;
    private Long performanceId;
    /** 공연 시작 시각 */
    private LocalDateTime startAt;
    /** 예매 시작 시각 */
    private LocalDateTime bookingOpenAt;
}
