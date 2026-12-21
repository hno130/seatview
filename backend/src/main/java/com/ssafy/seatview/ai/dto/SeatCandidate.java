package com.ssafy.seatview.ai.dto;

import java.math.BigDecimal;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter @Setter @NoArgsConstructor
public class SeatCandidate {          // 추천 후보 좌석(DB 한 줄)
	private Long scheduleSeatId;
	private Long seatId;
	private String seatCode;
	private String floor;
	private String section;
	private String rowLabel;
	private Integer seatNumber;
	private String gradeName;
	private Integer price;
	private BigDecimal distanceM;
	private BigDecimal headTurnDeg;
	private BigDecimal pitchDeg;
	private BigDecimal visibility;
	private BigDecimal clearanceCm;   // 앞사람 머리 위 여유(cm), 앞사람 없으면 null
}