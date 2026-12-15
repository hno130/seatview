package com.ssafy.seatview.ai.dto;

import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter @Setter @NoArgsConstructor
public class AiChatRequest {
	private Long scheduleId;            // 보고 있는 회차. 아직 안 골랐으면 null
	@NotBlank @Size(max = 300)
	private String message;             // 사용자가 쓴 말
	@Valid @Size(max = 6)
	private List<ChatMessage> history;  // 직전 대화(최근 6개)
	@Size(max = 4)
	private List<Long> selectedSeatIds; // 지금 체크해 둔 좌석. "이 자리 어때?" 같은 질문에 씀
}