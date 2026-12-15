package com.ssafy.seatview.browse.service;

import java.util.HashSet;
import java.util.List;

import org.springframework.stereotype.Service;

import com.ssafy.seatview.browse.dao.SeatMapper;
import com.ssafy.seatview.browse.dto.SeatCompareResponse;
import com.ssafy.seatview.browse.dto.SeatMapResponse;
import com.ssafy.seatview.common.exception.BusinessException;
import com.ssafy.seatview.common.exception.ErrorCode;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class SeatService {
	private final SeatMapper seatMapper;
	
	public List<SeatMapResponse> getSeatMap(Long scheduleId){
		return seatMapper.findSeatMap(scheduleId);
	}
	
	public List<SeatCompareResponse> compareSeats(Long scheduleId, List<Long> seatIds){
		if(seatIds.isEmpty() || seatIds.size() > 4) {
			throw new BusinessException(ErrorCode.INVALID_REQUEST, "좌석은 1~4개까지 고를 수 있어요.");
		}
		if(new HashSet<>(seatIds).size() != seatIds.size()) {
			throw new BusinessException(ErrorCode.INVALID_REQUEST, "같은 좌석이 여러개 들어 있어요.");
		}
		List<SeatCompareResponse> seats = seatMapper.findCompareSeats(scheduleId, seatIds);
		if(seats.size() != seatIds.size()) {
			throw new BusinessException(ErrorCode.NOT_FOUND, "좌석을 찾을 수 없습니다.");
		}
		return seats;
	}
}
