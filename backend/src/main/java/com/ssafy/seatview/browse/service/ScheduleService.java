package com.ssafy.seatview.browse.service;

import java.util.List;

import org.springframework.stereotype.Service;

import com.ssafy.seatview.browse.dao.ScheduleMapper;
import com.ssafy.seatview.domain.Schedule;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class ScheduleService {
	
	private final ScheduleMapper scheduleMapper;
	
	public List<Schedule> getSchedule(long performanceid){
		return scheduleMapper.findById(performanceid);
	}
}
