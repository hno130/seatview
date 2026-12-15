package com.ssafy.seatview.browse.dao;

import java.util.List;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.seatview.browse.dto.SeatCompareResponse;
import com.ssafy.seatview.browse.dto.SeatMapResponse;

@Mapper
public interface SeatMapper {
	List<SeatMapResponse> findSeatMap(@Param("scheduleId") Long scheduleId);
	List<SeatCompareResponse> findCompareSeats(@Param("scheduleId") Long scheduleId, @Param("seatIds") List<Long> seatId);
}
