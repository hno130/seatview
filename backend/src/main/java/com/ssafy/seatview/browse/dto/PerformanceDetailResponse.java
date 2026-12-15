package com.ssafy.seatview.browse.dto;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 공연 상세 화면(목업 2번).
 * performance 한 행 + 공연장 이름, 총 좌석 수 + 3D 시야 화면(목업 4번)에서 쓸 공연장 정보
 */
@Getter
@Setter
@NoArgsConstructor
public class PerformanceDetailResponse {
	private Long performanceId;
	private Long venueId;
	private String title;
	private String posterUrl;
	private String description;
	private Integer runningMinutes;

	/** venue.name. 예: 우리금융아트홀 */
	private String venueName;
	/** 공연장 전체 좌석 수. 예: 1,184석 */
	private Integer totalSeats;
	/** 3D 화면이 읽는 생성기 설정 JSON 경로 (venue.model_url) */
	private String modelUrl;
	/** 시야 근거 등급 A, B, C (venue.evidence_grade) */
	private String evidenceGrade;
}
