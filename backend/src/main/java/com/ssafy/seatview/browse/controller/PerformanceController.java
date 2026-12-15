package com.ssafy.seatview.browse.controller;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.seatview.browse.dto.PerformanceDetailResponse;
import com.ssafy.seatview.browse.dto.PerformanceListResponse;
import com.ssafy.seatview.browse.dto.ScheduleResponse;
import com.ssafy.seatview.browse.service.PerformanceService;
import com.ssafy.seatview.browse.service.PriceGradeService;
import com.ssafy.seatview.browse.service.ScheduleService;
import com.ssafy.seatview.domain.PriceGrade;

import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/performances")
@RequiredArgsConstructor
public class PerformanceController {
    private final PerformanceService performanceService;
    private final PriceGradeService priceGradeService;
    private final ScheduleService scheduleService;
    @GetMapping
    public List<PerformanceListResponse> list() {
        return performanceService.getPerformances();
    }
    
    @GetMapping("/{performanceId}")
    public PerformanceDetailResponse detail(@PathVariable("performanceId") Long performanceId) {
    	return performanceService.getPerformance(performanceId);
    }
    
    @GetMapping("/{performanceId}/schedules")
    public List<ScheduleResponse> schedule(@PathVariable("performanceId") Long performanceId){
    	return scheduleService.getSchedule(performanceId);
    }
    
    @GetMapping("/{performanceId}/grades")
    public List<PriceGrade> grade(@PathVariable("performanceId") long performanceId){
    	return priceGradeService.getPriceGrade(performanceId);
    }
}
