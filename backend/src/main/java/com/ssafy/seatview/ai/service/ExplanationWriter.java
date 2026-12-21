package com.ssafy.seatview.ai.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Component;

import com.ssafy.seatview.ai.client.LlmClient;
import com.ssafy.seatview.ai.client.LlmExplanation;
import com.ssafy.seatview.ai.dto.ChatMessage;
import com.ssafy.seatview.ai.dto.SeatCandidate;
import com.ssafy.seatview.ai.dto.SeatPreference;
import com.ssafy.seatview.ai.dto.SeatRecommendation;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import tools.jackson.databind.json.JsonMapper;

/** ③ 설명 쓰기: 서버가 고른 추천 좌석을 AI가 사람 말로 설명한다. AI가 실패하면 고정 문장으로 대신한다 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ExplanationWriter {
	private final LlmClient llmClient;
	private final JsonMapper jsonMapper;

	/** fallback=true면 AI 대신 고정 문장으로 쓴 결과 */
	public record Result(String reply, List<String> reasons, boolean fallback) {}

	private static final String PROMPT = """
			너는 공연 좌석 추천 서비스 VVS의 안내원이야. 공연장은 우리금융아트홀이야.
			사용자 질문(question), 검색 조건(conditions), 서버가 이미 골라 둔 추천 좌석(recommendations)을 JSON으로 줄게.
			좌석을 새로 고르거나 순서를 바꾸지 말고, 주어진 추천만 설명해.

			아래 두 키만 가진 JSON 객체 하나로 답해.
			{"reply": "전체 답변 2~3문장", "reasons": ["1순위 설명", "2순위 설명", "3순위 설명"]}
			reasons는 recommendations와 개수와 순서가 같아야 해.

			지표 뜻(recommendations 안 seats의 값)
			- distanceM: 무대 중심까지 거리(m). 작을수록 가까워.
			- headTurnDeg: 고개를 돌리는 각도(°). 0에 가까울수록 정면이야.
			- pitchDeg: 시선 각도(°). +는 올려다봄, -는 내려다봄.
			- visibility: 무대가 가림 없이 보이는 비율(0~1).
			- clearanceCm: 앞사람 머리 위 여유(cm, 키 170cm 기준). 0 이상이면 앞사람 머리 위로 무대 앞 끝까지 보이고,
			  -6보다 작으면 앞사람 머리가 무대 앞쪽을 가려. null이면 앞에 사람이 없는 자리야.
			- price, totalPrice: 원. gradeName: 가격 등급.

			규칙
			- 해요체 한국어. reason 하나는 1~2문장.
			- 숫자는 주어진 값만 써. 반올림은 해도 되지만 없는 숫자를 지어내지 마.
			- 사용자가 중요하게 말한 조건(예산, 인원, 시야, 가까움, 가운데)부터 짚어.
			- 장점만 쓰지 말고 아쉬운 점이 있으면 한 가지 같이 말해(예: 조금 멀어요, 고개를 살짝 돌려야 해요).
			- 좌석 이름은 label을 그대로 써.
			- 질문이 좌석과 상관없으면 reply에서 좌석 추천을 도와주는 안내원이라고 짧게 말하고, 아래 추천은 참고용이라고 해.
			""";

	public Result write(String message, SeatPreference pref, List<SeatRecommendation> recs) {
		if (recs.isEmpty()) {
			return new Result("조건에 맞는 빈 좌석을 찾지 못했어요. 예산을 조금 올리거나 구역 조건을 빼고 다시 물어봐 주세요.",
					List.of(), false);
		}
		try {
			Map<String, Object> input = new LinkedHashMap<>();
			input.put("question", message);
			input.put("conditions", pref);
			input.put("recommendations", recs);
			String json = llmClient.chat(PROMPT,
					List.of(new ChatMessage("user", jsonMapper.writeValueAsString(input))), true);
			LlmExplanation ex = jsonMapper.readValue(json, LlmExplanation.class);
			if (ex.getReply() == null || ex.getReasons() == null || ex.getReasons().size() != recs.size()) {
				throw new IllegalStateException("설명 개수가 추천 개수와 다름");
			}
			return new Result(ex.getReply(), ex.getReasons(), false);
		} catch (Exception e) {
			log.warn("설명 쓰기 AI 실패, 고정 문장으로 대신함: {}", e.getMessage());
			return new Result("조건에 맞는 좌석 " + recs.size() + "곳을 골랐어요.", template(recs), true);
		}
	}

	/** AI가 안 될 때 쓰는 고정 문장 */
	private List<String> template(List<SeatRecommendation> recs) {
		List<String> out = new ArrayList<>();
		for (SeatRecommendation r : recs) {
			SeatCandidate s = r.getSeats().get(0);
			String clear = s.getClearanceCm() == null ? "앞에 사람이 없는 자리예요."
					: s.getClearanceCm().doubleValue() >= 0 ? "앞사람 머리 위로 무대 앞 끝까지 보여요."
					: "앞사람 머리에 무대 앞쪽이 조금 걸릴 수 있어요.";
			String dist = s.getDistanceM() == null ? "" : String.format(" 무대까지 약 %.0fm예요.", s.getDistanceM().doubleValue());
			out.add(String.format("총 %,d원이에요.%s %s", r.getTotalPrice(), dist, clear));
		}
		return out;
	}
}
