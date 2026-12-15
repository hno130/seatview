package com.ssafy.seatview.browse.dto;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class SeatMapResponse {
	private Long seatId;
	private String seatCode;
	private String floor;
	private String section;
	private String rowLabel;
	private Integer seatNumber;
	private String kind;
	private Long scheduleSeatId;
	private String gradeName;
	private String status;
	private Integer price;
}
