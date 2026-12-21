package com.ssafy.seatview.ai.client;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.ssafy.seatview.ai.dto.ChatMessage;

@JsonIgnoreProperties(ignoreUnknown = true)
public record LlmResponse(List<Choice> choices) {
	@JsonIgnoreProperties(ignoreUnknown = true)
	public record Choice(ChatMessage message) {}
	public String text() { return choices.get(0).message().getContent(); }
}