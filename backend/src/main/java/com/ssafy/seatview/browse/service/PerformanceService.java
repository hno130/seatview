package com.ssafy.seatview.browse.service;

import java.util.List;

import org.springframework.stereotype.Service;

import com.ssafy.seatview.browse.dao.PerformanceMapper;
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
}