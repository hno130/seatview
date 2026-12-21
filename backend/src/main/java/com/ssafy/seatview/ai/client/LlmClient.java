package com.ssafy.seatview.ai.client;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import com.ssafy.seatview.ai.dto.ChatMessage;

@Component
public class LlmClient {
	private final RestClient restClient;
	private final String model;

	public LlmClient(@Value("${app.ai.base-url}") String baseUrl,
	                 @Value("${app.ai.api-key}") String apiKey,
	                 @Value("${app.ai.model}") String model) {
		SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
		factory.setConnectTimeout(Duration.ofSeconds(5));
		factory.setReadTimeout(Duration.ofSeconds(30));   // AI 답이 늦으면 30초에서 끊음
		this.restClient = RestClient.builder()
				.baseUrl(baseUrl)
				.defaultHeader(HttpHeaders.AUTHORIZATION, "Bearer " + apiKey)
				.requestFactory(factory)
				.build();
		this.model = model;
	}

	/** 지시문 + 대화를 보내고 AI 답을 문자열로 받는다. json=true면 JSON 객체로만 답하게 한다 */
	public String chat(String system, List<ChatMessage> messages, boolean json) {
		List<ChatMessage> all = new ArrayList<>();
		all.add(new ChatMessage("developer", system));   // 지시문은 맨 앞에 한 번만(GMS 예시처럼 developer 역할)
		all.addAll(messages);
		LlmRequest req = new LlmRequest(model, all, json ? new LlmRequest.ResponseFormat("json_object") : null);
		LlmResponse res = restClient.post()
				.uri("/chat/completions")
				.contentType(MediaType.APPLICATION_JSON)
				.body(req)
				.retrieve()
				.body(LlmResponse.class);
		return res.text();
	}
}