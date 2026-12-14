package com.ssafy.seatview.browse.dao;

import java.util.List;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.seatview.domain.PriceGrade;

@Mapper
public interface PriceGradeMapper {
	List<PriceGrade> findById(@Param("performanceId") Long performanceId);
}
