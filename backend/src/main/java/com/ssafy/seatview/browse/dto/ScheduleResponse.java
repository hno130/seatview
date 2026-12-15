package com.ssafy.seatview.browse.dto;

import java.time.LocalDateTime;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 회차 선택(목업 2번). schedule 한 행 + 남은 좌석 수.
 * "12/16 10:00 오픈"처럼 아직 안 열린 회차는 화면에서 bookingOpenAt을 보고 판단한다.
 */
@Getter
@Setter
@NoArgsConstructor
public class ScheduleResponse {
	private Long scheduleId;
	private Long performanceId;
	/** 공연 시작 시각 */
	private LocalDateTime startAt;
	/** 예매 시작 시각 */
	private LocalDateTime bookingOpenAt;
	/** 지금 고를 수 있는 좌석 수 (AVAILABLE + 선점 시간이 지난 HELD). 예: 남은 좌석 1,041석 */
	private Integer remainingSeats;
}
