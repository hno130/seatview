package com.ssafy.seatview.ai.controller;

import java.util.List;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.seatview.ai.dto.AiChatRequest;
import com.ssafy.seatview.ai.dto.AiChatResponse;
import com.ssafy.seatview.ai.dto.SeatPreference;
import com.ssafy.seatview.ai.dto.SeatRecommendation;
import com.ssafy.seatview.ai.service.AiRecommendService;
import com.ssafy.seatview.ai.service.PreferenceExtractor;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/ai")
@RequiredArgsConstructor
public class AiController {
	private final AiRecommendService aiRecommendService;
	private final PreferenceExtractor preferenceExtractor;

	/** AI 좌석 추천(화면에서 부를 것). scheduleId가 없으면 회차부터 고르라고 답한다 */
	@PostMapping("/recommend")
	public AiChatResponse recommend(@RequestBody @Valid AiChatRequest request) {
		return aiRecommendService.chat(request);
	}
}
