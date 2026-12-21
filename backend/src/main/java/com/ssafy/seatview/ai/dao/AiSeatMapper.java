package com.ssafy.seatview.ai.dao;

import java.util.List;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.seatview.ai.dto.SeatCandidate;
import com.ssafy.seatview.ai.dto.SeatPreference;

@Mapper
public interface AiSeatMapper {
	List<SeatCandidate> findCandidates(@Param("scheduleId") Long scheduleId, @Param("pref") SeatPreference pref);
}
