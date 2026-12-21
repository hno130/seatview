package com.ssafy.seatview.ai.service;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Component;

import com.ssafy.seatview.ai.dto.SeatCandidate;
import com.ssafy.seatview.ai.dto.SeatPreference;

@Component
public class SeatScorer {

	/** 좌석 하나의 점수. 클수록 좋은 자리 */
	public double score(SeatCandidate s, SeatPreference pref, int maxPrice) {
		double vis = num(s.getVisibility(), 1.0);                       // 가림 없이 보이는 비율 0~1
		double raw = s.getClearanceCm() == null ? 5 : s.getClearanceCm().doubleValue();
		if (s.getClearanceCm() != null && pref.getHeightCm() != null) raw += 0.4 * (pref.getHeightCm() - 170);
		double clear = Math.max(-10, Math.min(10, raw));
		double turn = Math.abs(num(s.getHeadTurnDeg(), 0));
		double dist = num(s.getDistanceM(), 20);
		double price = maxPrice > 0 ? (double) s.getPrice() / maxPrice : 0;
		
		double wVis = 3, wClear = 1, wTurn = 1, wDist = 1, wPrice = 0;
		switch (pref.getPriority()) {
			case "VIEW"   -> { wVis = 6; wClear = 2; }
			case "CLOSE"  -> wDist = 3;
			case "CENTER" -> wTurn = 3;
			case "PRICE"  -> wPrice = 2;
			default -> {}
		}
		return wVis * vis + wClear * clear / 10 - wTurn * turn / 30 - wDist * dist / 40 - wPrice * price;
	}

	/** 같은 층·구역·열에서 번호가 이어지는 count석 묶음을 모두 찾는다. 연석이 아니면 한 석씩 */
	public List<List<SeatCandidate>> groups(List<SeatCandidate> seats, int count, boolean together) {
		int size = together ? count : 1;
		Map<String, List<SeatCandidate>> rows = new LinkedHashMap<>();
		for (SeatCandidate s : seats) {
			rows.computeIfAbsent(rowKey(s), k -> new ArrayList<>()).add(s);
		}
		List<List<SeatCandidate>> out = new ArrayList<>();
		for (List<SeatCandidate> row : rows.values()) {
			row.sort(Comparator.comparing(SeatCandidate::getSeatNumber));
			for (int i = 0; i + size <= row.size(); i++) {
				List<SeatCandidate> w = row.subList(i, i + size);
				// 첫 번호와 끝 번호 차이가 size-1이면 중간이 빠지지 않은 연속 좌석
				if (w.get(size - 1).getSeatNumber() - w.get(0).getSeatNumber() == size - 1) {
					out.add(new ArrayList<>(w));
				}
			}
		}
		return out;
	}

	public String rowKey(SeatCandidate s) {
		return s.getFloor() + "-" + s.getSection() + "-" + s.getRowLabel();
	}

	private double num(BigDecimal v, double fallback) {
		return v == null ? fallback : v.doubleValue();
	}
}