package com.ssafy.seatview.domain;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;

/** performance 테이블 한 행 (공연) */
@Getter
@Setter
@NoArgsConstructor
@ToString
public class Performance {

    private Long performanceId;
    private Long venueId;
    private String title;
    private String posterUrl;
    private String description;
    private Integer runningMinutes;
}
