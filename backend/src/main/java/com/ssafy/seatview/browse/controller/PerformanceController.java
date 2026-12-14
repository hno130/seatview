package com.ssafy.seatview.browse.controller;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.seatview.browse.service.PerformanceService;
import com.ssafy.seatview.domain.Performance;
import com.ssafy.seatview.domain.Seat;

import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/performances")
@RequiredArgsConstructor
public class PerformanceController {
    private final PerformanceService performanceService;

    @GetMapping
    public List<Performance> list() {
        return performanceService.getPerformances();
    }
    
    @GetMapping("/{performanceId}")
    public Performance detail(@PathVariable("performanceId") long performanceId) {
    	return performanceService.getPerformance(performanceId);
    }
}