package com.ssafy.seatview.booking.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.seatview.booking.dto.HoldRequest;
import com.ssafy.seatview.booking.dto.HoldResponse;
import com.ssafy.seatview.booking.service.HoldService;

import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Slf4j
@RestController
@RequestMapping("/api/schedules")
@RequiredArgsConstructor
public class HoldController {

	private final HoldService bService;
	
	
	@Operation(summary = "좌석 선점")
	@PostMapping("/{scheduleId}/holds")
	public ResponseEntity<?> holds(@PathVariable Long scheduleId, 
								   @AuthenticationPrincipal Long memberId, 
								   @Valid @RequestBody HoldRequest holdRequest){
		
		HoldResponse result = bService.hold(scheduleId, memberId, holdRequest.getSeatCodes());
	    return ResponseEntity.status(HttpStatus.CREATED).body(result);
	}
}
