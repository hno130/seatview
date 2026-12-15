package com.ssafy.seatview.browse.service;

import java.util.List;

import org.springframework.stereotype.Service;

import com.ssafy.seatview.browse.dao.PerformanceMapper;
import com.ssafy.seatview.browse.dto.PerformanceDetailResponse;
import com.ssafy.seatview.browse.dto.PerformanceListResponse;
import com.ssafy.seatview.common.exception.BusinessException;
import com.ssafy.seatview.common.exception.ErrorCode;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class PerformanceService {
    private final PerformanceMapper performanceMapper;

    public List<PerformanceListResponse> getPerformances() {
        return performanceMapper.findAll();
    }
    
    public PerformanceDetailResponse getPerformance(Long performanceId) {
    	PerformanceDetailResponse performance = performanceMapper.findDetailById(performanceId);
    	
    	if(performance == null) {
    		throw new BusinessException(ErrorCode.NOT_FOUND, "공연이 없습니다.");
    	}
    	
    	return performance;
    }
}
