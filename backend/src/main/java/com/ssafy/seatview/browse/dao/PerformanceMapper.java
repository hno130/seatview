package com.ssafy.seatview.browse.dao;

import java.util.List;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.seatview.domain.Performance;
import com.ssafy.seatview.domain.Seat;

@Mapper
public interface PerformanceMapper {
    List<Performance> findAll();
    Performance findById(@Param("performanceId") Long performanceId);
}