package com.ssafy.seatview.booking.controller;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.seatview.booking.dto.HoldRequest;
import com.ssafy.seatview.booking.dto.HoldResponse;
import com.ssafy.seatview.booking.service.HoldService;

import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Slf4j
@RestController
@RequestMapping("/api/schedules")
@RequiredArgsConstructor
public class HoldController {

	private final HoldService bService;
	
	
	@Operation(summary = "좌석 선점 및 예매 생성")
	@PostMapping("/{scheduleId}/holds")
	public ResponseEntity<?> holds(@PathVariable Long scheduleId, 
								   @AuthenticationPrincipal Long memberId, 
								   @Valid @RequestBody HoldRequest holdRequest){
		
		HoldResponse result = bService.hold(scheduleId, memberId, holdRequest.getSeatCodes());
	    return ResponseEntity.status(HttpStatus.CREATED).body(result);
	}
	
//	@Operation(summary = "선점 풀기")
//	@DeleteMapping("/{scheduleId}/holds")
//	public ResponseEntity<Void> release(@PathVariable("scheduleId") Long scheduleId,
//	                                    @RequestParam @NotBlank List<String> seatCodes,
//	                                    @AuthenticationPrincipal Long memberId) {
//	    bService.releaseMyHold(scheduleId, memberId, seatCodes);
//	    return ResponseEntity.noContent().build();
//	}
}
