package com.ssafy.seatview.browse.dao;

import java.util.List;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.seatview.browse.dto.SeatMapResponse;

import lombok.RequiredArgsConstructor;

@Mapper
public interface SeatMapper {
	List<SeatMapResponse> findSeatMap(@Param("scheduleId") Long scheduleId);
}
