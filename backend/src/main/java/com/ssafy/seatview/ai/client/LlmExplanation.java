package com.ssafy.seatview.ai.client;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** ③ 설명 쓰기에서 AI가 돌려주는 JSON */
@Getter
@Setter
@NoArgsConstructor
@JsonIgnoreProperties(ignoreUnknown = true)
public class LlmExplanation {
	private String reply;            // 전체 답변
	private List<String> reasons;    // 추천마다 한 줄, 순서 = rank
}
