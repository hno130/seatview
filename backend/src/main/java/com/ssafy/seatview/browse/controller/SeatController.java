package com.ssafy.seatview.browse.controller;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.seatview.browse.dto.SeatCompareResponse;
import com.ssafy.seatview.browse.dto.SeatMapResponse;
import com.ssafy.seatview.browse.service.SeatService;

import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/schedules")
@RequiredArgsConstructor
public class SeatController {
	private final SeatService seatService;
	
	@GetMapping("/{scheduleId}/seats")
	public List<SeatMapResponse> seatMap(@PathVariable("scheduleId") Long scheduleId){
		return seatService.getSeatMap(scheduleId);
	}
	@GetMapping("/{scheduleId}/seats/compare")
	public List<SeatCompareResponse> compare(@PathVariable("scheduleId") Long scheduleId, @RequestParam("seatIds") List<Long> seatIds){
		return seatService.compareSeats(scheduleId, seatIds);
	}
}
