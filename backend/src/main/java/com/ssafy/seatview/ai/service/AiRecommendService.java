package com.ssafy.seatview.ai.service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import org.springframework.stereotype.Service;

import com.ssafy.seatview.ai.dao.AiSeatMapper;
import com.ssafy.seatview.ai.dto.AiChatRequest;
import com.ssafy.seatview.ai.dto.AiChatResponse;
import com.ssafy.seatview.ai.dto.SeatCandidate;
import com.ssafy.seatview.ai.dto.SeatPreference;
import com.ssafy.seatview.ai.dto.SeatRecommendation;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class AiRecommendService {
	private final AiSeatMapper aiSeatMapper;
	private final SeatScorer seatScorer;
	private final PreferenceExtractor preferenceExtractor;
	private final ExplanationWriter explanationWriter;

	/** AI 좌석 추천: ① 조건 뽑기(AI) → ② 후보·점수(SQL+Java) → ③ 설명 쓰기(AI) */
	public AiChatResponse chat(AiChatRequest req) {
		AiChatResponse res = new AiChatResponse();
		PreferenceExtractor.Result ex = preferenceExtractor.extract(req.getMessage(), req.getHistory());
		res.setUnderstood(ex.preference());

		if (req.getScheduleId() == null) {
			res.setReply("먼저 공연과 회차를 골라 주세요. 그 회차의 빈 좌석 중에서 추천해 드릴게요.");
			res.setRecommendations(List.of());
			res.setFallback(ex.fallback());
			return res;
		}
		List<SeatRecommendation> recs = recommend(req.getScheduleId(), ex.preference());   // 여기서 조건도 정리됨
		ExplanationWriter.Result w = explanationWriter.write(req.getMessage(), ex.preference(), recs);
		for (int i = 0; i < recs.size(); i++) recs.get(i).setReason(w.reasons().get(i));

		res.setReply(w.reply());
		res.setRecommendations(recs);
		res.setFallback(ex.fallback() || w.fallback());
		return res;
	}

	/** 조건(SeatPreference)만으로 추천 상위 3개 */
	public List<SeatRecommendation> recommend(Long scheduleId, SeatPreference input) {
		SeatPreference pref = normalize(input);
		List<SeatCandidate> seats = aiSeatMapper.findCandidates(scheduleId, pref);
		int maxPrice = seats.stream().mapToInt(SeatCandidate::getPrice).max().orElse(0);

		// 묶음마다 점수(좌석 점수 평균)를 매기고 높은 순으로
		record Scored(List<SeatCandidate> group, double score) {}
		List<Scored> scored = new ArrayList<>();
		for (List<SeatCandidate> g : seatScorer.groups(seats, pref.getCount(), pref.getTogether())) {
			double avg = g.stream().mapToDouble(s -> seatScorer.score(s, pref, maxPrice)).average().orElse(0);
			scored.add(new Scored(g, avg));
		}
		scored.sort(Comparator.comparingDouble(Scored::score).reversed());

		// 상위 3개. 같은 열은 한 번만 넣어서 비슷한 자리만 나오지 않게
		List<SeatRecommendation> result = new ArrayList<>();
		Set<String> usedRows = new HashSet<>();
		for (Scored sc : scored) {
			if (result.size() == 3) break;
			if (!usedRows.add(seatScorer.rowKey(sc.group().get(0)))) continue;
			result.add(toRecommendation(result.size() + 1, sc.group()));
		}
		return result;
	}

	/** null·이상한 값을 정리한다. AI가 준 값도 여기를 거친다 */
	private SeatPreference normalize(SeatPreference in) {
		SeatPreference p = in == null ? new SeatPreference() : in;
		int count = p.getCount() == null ? 1 : Math.max(1, Math.min(4, p.getCount()));
		p.setCount(count);
		if (p.getTogether() == null) p.setTogether(count > 1);       // 여러 명이면 기본은 연석
		String pr = p.getPriority() == null ? "BALANCED" : p.getPriority().trim().toUpperCase();
		p.setPriority(Set.of("VIEW", "PRICE", "CLOSE", "CENTER").contains(pr) ? pr : "BALANCED");
		if (p.getFloor() != null) p.setFloor(p.getFloor().trim().toUpperCase());          // "1f" → "1F"
		if (p.getSections() != null) p.setSections(p.getSections().stream().map(String::toUpperCase).toList());
		return p;
	}

	private SeatRecommendation toRecommendation(int rank, List<SeatCandidate> g) {
		SeatCandidate first = g.get(0), last = g.get(g.size() - 1);
		SeatRecommendation r = new SeatRecommendation();
		r.setRank(rank);
		r.setLabel(first.getFloor().replace("F", "층") + " " + first.getSection() + "구역 "
				+ first.getRowLabel() + "열 "
				+ (g.size() == 1 ? first.getSeatNumber() + "번" : first.getSeatNumber() + "~" + last.getSeatNumber() + "번"));
		r.setSeatIds(g.stream().map(SeatCandidate::getSeatId).toList());
		r.setTotalPrice(g.stream().mapToInt(SeatCandidate::getPrice).sum());
		r.setSeats(g);
		return r;   // reason은 나중에 AI가 채운다
	}
}