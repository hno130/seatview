package com.ssafy.seatview.ai.service;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.stereotype.Component;

import com.ssafy.seatview.ai.client.LlmClient;
import com.ssafy.seatview.ai.dto.ChatMessage;
import com.ssafy.seatview.ai.dto.SeatPreference;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import tools.jackson.databind.json.JsonMapper;

/** ① 조건 뽑기: 사용자 말 → SeatPreference. AI가 실패하면 규칙(정규식)으로 뽑는다 */
@Slf4j
@Component
@RequiredArgsConstructor
public class PreferenceExtractor {
	private final LlmClient llmClient;
	private final JsonMapper jsonMapper;   // Spring Boot 4가 자동으로 만들어 주는 Jackson 3 객체

	/** fallback=true면 AI 대신 규칙으로 뽑은 결과 */
	public record Result(SeatPreference preference, boolean fallback) {}

	private static final String PROMPT = """
			너는 공연 좌석 추천 서비스 VVS에서 사용자의 말을 좌석 검색 조건으로 바꾸는 역할이야.
			공연장은 우리금융아트홀이고, 1층은 A·B·C구역(B가 가운데), 2층은 D·E·F구역(E가 가운데)이야.

			사용자의 마지막 말을 앞 대화 흐름까지 고려해서 읽고, 아래 키만 가진 JSON 객체 하나로만 답해.
			설명이나 다른 글자는 쓰지 마.
			{
			  "budgetMax": 1석 가격 상한(원, 정수) 또는 null,
			  "count": 좌석 수(1~4 정수) 또는 null,
			  "together": 붙어 앉아야 하면 true, 따로 앉아도 되면 false, 말이 없으면 null,
			  "floor": "1F" 또는 "2F" 또는 null,
			  "sections": ["A"~"F" 중 고른 구역 목록] 또는 null,
			  "priority": "VIEW", "PRICE", "CLOSE", "CENTER", "BALANCED" 중 하나,
			  "heightCm": 사용자가 말한 자기 키(cm, 정수) 또는 null
			}

			규칙
			- 사용자가 말하지 않은 조건은 지어내지 말고 null로 둬.
			- 금액: "4만원" = 40000. "둘이 합쳐 10만원"처럼 총액이면 좌석 수로 나눠 1석 가격으로 바꿔.
			- 인원: 혼자 = 1, 둘이·커플·두 명 = 2. 4명보다 많으면 4.
			- priority: 잘 보이는·가리지 않는 자리 = VIEW, 싼 자리·가성비 = PRICE,
			  무대 가까이·배우 얼굴 = CLOSE, 가운데·정면 = CENTER, 특별한 말이 없으면 BALANCED.
			- "가운데 구역"을 말하면 sections에 넣어. 1층이면 ["B"], 2층이면 ["E"], 층을 말하지 않았으면 ["B","E"].
			- 앞 대화에서 정한 조건은 사용자가 바꾸지 않는 한 그대로 이어 가.
			  예: 앞에서 "둘이 4만원 이하"라 했고 이번에 "더 잘 보이는 데로"라면 count 2, budgetMax 40000, priority VIEW.
			- 좌석 추천과 상관없는 말이면 모든 값을 null, priority는 BALANCED로 둬.

			예시
			사용자: 4만원 이하로 둘이 나란히, 무대 잘 보이는 자리
			{"budgetMax":40000,"count":2,"together":true,"floor":null,"sections":null,"priority":"VIEW","heightCm":null}
			사용자: 혼자 가는데 2층 가운데쪽 싼 자리 있어요? 키가 158이에요
			{"budgetMax":null,"count":1,"together":null,"floor":"2F","sections":["E"],"priority":"PRICE","heightCm":158}
			사용자: 가족 4명이 따로 앉아도 돼요. 배우 얼굴 가까이서 보고 싶어요
			{"budgetMax":null,"count":4,"together":false,"floor":null,"sections":null,"priority":"CLOSE","heightCm":null}
			""";

	public Result extract(String message, List<ChatMessage> history) {
		List<ChatMessage> messages = new ArrayList<>();
		if (history != null) {
			for (ChatMessage m : history) {
				// 화면에서 온 대화는 user·assistant만 넘긴다(지시문을 몰래 끼워 넣지 못하게)
				if ("user".equals(m.getRole()) || "assistant".equals(m.getRole())) messages.add(m);
			}
		}
		messages.add(new ChatMessage("user", message));
		try {
			String json = llmClient.chat(PROMPT, messages, true);
			return new Result(jsonMapper.readValue(json, SeatPreference.class), false);
		} catch (Exception e) {
			log.warn("조건 뽑기 AI 실패, 규칙으로 대신함: {}", e.getMessage());
			return new Result(byRules(message), true);
		}
	}

	/** AI가 안 될 때: 인원·금액·층·구역·우선순위·키만 정규식으로 뽑는다 */
	SeatPreference byRules(String text) {
		SeatPreference p = new SeatPreference();
		String t = text.replace(" ", "");   // "4 만원", "두 명" 같은 띄어쓰기 무시
		Matcher m;

		// 인원
		if ((m = Pattern.compile("(\\d)(명|석|자리|인)").matcher(t)).find()) p.setCount(Integer.parseInt(m.group(1)));
		else if (find(t, "혼자|한명")) p.setCount(1);
		else if (find(t, "둘이|두명|커플")) p.setCount(2);
		else if (find(t, "셋이|세명")) p.setCount(3);
		else if (find(t, "넷이|네명")) p.setCount(4);
		if (p.getCount() != null && p.getCount() > 1) p.setTogether(!t.contains("따로"));

		// 금액: "4만원", "4.5만", "40000원"
		if ((m = Pattern.compile("(\\d+(?:\\.\\d+)?)만").matcher(t)).find()) {
			p.setBudgetMax((int) Math.round(Double.parseDouble(m.group(1)) * 10000));
		} else if ((m = Pattern.compile("(\\d{4,7})원").matcher(t)).find()) {
			p.setBudgetMax(Integer.parseInt(m.group(1)));
		}
		if (p.getBudgetMax() != null && p.getCount() != null && p.getCount() > 1 && find(t, "합쳐|총")) {
			p.setBudgetMax(p.getBudgetMax() / p.getCount());   // 총액 → 1석 가격
		}

		// 층·구역
		if (t.contains("1층")) p.setFloor("1F");
		else if (t.contains("2층")) p.setFloor("2F");
		List<String> sections = new ArrayList<>();
		m = Pattern.compile("([A-Fa-f])구역").matcher(t);
		while (m.find()) sections.add(m.group(1).toUpperCase());
		if (!sections.isEmpty()) p.setSections(sections);

		// 우선순위 ("비싼"은 PRICE로 잡지 않게)
		if (find(t, "잘보이|시야|가리지|안가리")) p.setPriority("VIEW");
		else if (find(t, "(?<!비)싼|싸게|저렴|가성비")) p.setPriority("PRICE");
		else if (find(t, "가까이|가까운|앞쪽|앞자리|배우")) p.setPriority("CLOSE");
		else if (find(t, "가운데|정면|중앙")) p.setPriority("CENTER");

		// 키
		if ((m = Pattern.compile("키가?(\\d{3})").matcher(t)).find()) p.setHeightCm(Integer.parseInt(m.group(1)));
		return p;
	}

	private boolean find(String text, String regex) {
		return Pattern.compile(regex).matcher(text).find();
	}
}