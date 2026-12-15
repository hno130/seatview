package com.ssafy.seatview.browse.service;

import java.util.List;

import org.springframework.stereotype.Service;

import com.ssafy.seatview.browse.dao.ScheduleMapper;
import com.ssafy.seatview.browse.dto.ScheduleResponse;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class ScheduleService {
	
	private final ScheduleMapper scheduleMapper;
	
	public List<ScheduleResponse> getSchedule(Long performanceId){
		return scheduleMapper.findByPerformanceId(performanceId);
	}
}
