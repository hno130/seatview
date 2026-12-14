package com.ssafy.seatview.browse.dao;

import java.util.List;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.seatview.domain.Schedule;

@Mapper
public interface ScheduleMapper {
	List<Schedule> findById(@Param("performanceId") Long performanceId);
}
