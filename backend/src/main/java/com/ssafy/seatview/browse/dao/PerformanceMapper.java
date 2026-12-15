package com.ssafy.seatview.browse.dao;

import java.util.List;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.seatview.browse.dto.PerformanceDetailResponse;
import com.ssafy.seatview.browse.dto.PerformanceListResponse;
import com.ssafy.seatview.domain.Performance;

@Mapper
public interface PerformanceMapper {
    /** 공연 목록 카드 (목업 1번) */
    List<PerformanceListResponse> findAll();

    /** 공연 한 행 그대로. 공연이 있는지만 확인할 때 쓴다 */
    Performance findById(@Param("performanceId") Long performanceId);

    /** 공연 상세 (목업 2번): 공연장 이름, 총 좌석 수, 3D 정보 포함 */
    PerformanceDetailResponse findDetailById(@Param("performanceId") Long performanceId);
}
