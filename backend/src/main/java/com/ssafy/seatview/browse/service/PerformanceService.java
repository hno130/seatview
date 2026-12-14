package com.ssafy.seatview.browse.service;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import com.ssafy.seatview.browse.dao.PerformanceMapper;
import com.ssafy.seatview.common.exception.BusinessException;
import com.ssafy.seatview.common.exception.ErrorCode;
import com.ssafy.seatview.domain.Performance;
import com.ssafy.seatview.domain.Seat;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class PerformanceService {
    private final PerformanceMapper performanceMapper;

    public List<Performance> getPerformances() {
        return performanceMapper.findAll();
    }
    
    public Performance getPerformance(long performanceId) {
    	Performance performance = performanceMapper.findById(performanceId);
    	
    	if(performance == null) {
    		throw new BusinessException(ErrorCode.NOT_FOUND, "공연이 없습니다.");
    	}
    	
    	return performance;
    }
}