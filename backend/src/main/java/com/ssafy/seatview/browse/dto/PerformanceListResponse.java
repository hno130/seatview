package com.ssafy.seatview.browse.dto;

import java.time.LocalDateTime;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 공연 목록 카드(목업 1번).
 * 장르(뮤지컬/콘서트/연극)는 performance 테이블에 컬럼이 없어서 아직 넣지 않았다.
 */
@Getter
@Setter
@NoArgsConstructor
public class PerformanceListResponse {
	private Long performanceId;
	private String title;
	private String posterUrl;
	private Integer runningMinutes;

	/** venue.name. 예: 우리금융아트홀 */
	private String venueName;
	/** 가장 싼 등급 가격. 예: 55,000원부터 */
	private Integer minPrice;
	/** 지금 예매 중인 회차 수. 예: 회차 2개 */
	private Integer openScheduleCount;
	/** 예매 중인 회차들의 남은 좌석 합계 */
	private Integer remainingSeats;
	/** 아직 예매가 안 열린 회차 중 가장 빠른 오픈 시각. 예: 12월 7일 오픈. 없으면 null */
	private LocalDateTime nextOpenAt;
	/** ON_SALE(예매 중), SOLD_OUT(매진), NOT_OPEN(예매 시작 전), CLOSED(예매할 회차 없음) */
	private String status;
}
