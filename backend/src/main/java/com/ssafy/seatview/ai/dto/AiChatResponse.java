package com.ssafy.seatview.ai.dto;

import java.util.List;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class AiChatResponse {
	private String reply;
	private SeatPreference understood;
	private List<SeatRecommendation> recommendations;
	private Boolean fallback;
}
