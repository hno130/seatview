package com.ssafy.seatview.ai.client;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.ssafy.seatview.ai.dto.ChatMessage;

@JsonInclude(JsonInclude.Include.NON_NULL)   // null인 필드는 아예 안 보냄(response_format: null이면 거절될 수 있음)
public record LlmRequest(
	String model,
	List<ChatMessage> messages,
	@JsonProperty("response_format") ResponseFormat responseFormat
) {
	public record ResponseFormat(String type) {}
}