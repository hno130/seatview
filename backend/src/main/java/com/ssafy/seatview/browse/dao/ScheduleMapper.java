package com.ssafy.seatview.browse.dao;

import java.util.List;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.seatview.browse.dto.ScheduleResponse;

@Mapper
public interface ScheduleMapper {
	/** 공연 번호로 회차 목록 찾기 (남은 좌석 수 포함) */
	List<ScheduleResponse> findByPerformanceId(@Param("performanceId") Long performanceId);
}
