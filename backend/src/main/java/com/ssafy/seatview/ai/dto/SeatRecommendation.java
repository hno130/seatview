package com.ssafy.seatview.ai.dto;

import java.util.List;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class SeatRecommendation {
	private Integer rank;
	private String label;
	private List<Long> seatIds;
	private Integer totalPrice;
	private String reason;
	private List<SeatCandidate> seats;
}
