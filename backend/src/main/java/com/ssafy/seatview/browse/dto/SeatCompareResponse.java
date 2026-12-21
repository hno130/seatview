package com.ssafy.seatview.browse.dto;

import java.math.BigDecimal;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class SeatCompareResponse {
	private Long scheduleSeatId;
	private Long seatId;
	private String seatCode;
	private String floor;
	private String section;
	private String rowLabel;
	private Integer seatNumber;
	private String kind;
	private String gradeName;
	private Integer price;
	private String status;
	private BigDecimal distanceM;
	private BigDecimal headTurnDeg;
	private BigDecimal pitchDeg;
	private BigDecimal visibility;
	private BigDecimal clearanceCm;
}
