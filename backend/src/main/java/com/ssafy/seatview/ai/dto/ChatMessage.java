package com.ssafy.seatview.ai.dto;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter @Setter @NoArgsConstructor @AllArgsConstructor
public class ChatMessage {
	@Pattern(regexp = "user|assistant|system")
	private String role;
	@Size(max = 2000)
	private String content;
}