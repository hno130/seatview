package com.ssafy.seatview.browse.service;

import java.util.List;

import org.springframework.stereotype.Service;

import com.ssafy.seatview.browse.dao.SeatMapper;
import com.ssafy.seatview.browse.dto.SeatMapResponse;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class SeatService {
	private final SeatMapper seatMapper;
	
	public List<SeatMapResponse> getSeatMap(Long scheduleId){
		return seatMapper.findSeatMap(scheduleId);
	}
}
