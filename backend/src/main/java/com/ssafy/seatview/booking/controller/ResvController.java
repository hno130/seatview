package com.ssafy.seatview.booking.controller;

import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.seatview.booking.dto.ReservationResponse;
import com.ssafy.seatview.booking.service.ReservationService;

import io.swagger.v3.oas.annotations.Operation;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Slf4j
@RestController
@RequestMapping("/api/reservations")
@RequiredArgsConstructor
public class ResvController {

	private final ReservationService rService;
	
	@Operation(summary = "S06 결제대기화면")
	@GetMapping("/{reservationId}")
	public ResponseEntity<?> showReservation(@PathVariable Long reservationId,
											 @AuthenticationPrincipal Long memberId){
		ReservationResponse resvDetail = rService.getReservationInfo(reservationId, memberId);
		return ResponseEntity.ok(resvDetail);
	}
	
	@DeleteMapping("/{reservationId}")
	public ResponseEntity<?> cancelReservation(@PathVariable Long reservationId,
											   @AuthenticationPrincipal Long memberId){
		rService.cancelReservation(reservationId, memberId);
		return ResponseEntity.noContent().build();
	}
	
	@Operation(summary = "결제 확정")
	@PostMapping("/{reservationId}/pay")
	public ResponseEntity<ReservationResponse> pay(@PathVariable Long reservationId,
	                                               @AuthenticationPrincipal Long memberId) {
	    rService.pay(reservationId, memberId);
	    return ResponseEntity.ok(rService.getReservationInfo(reservationId, memberId));   // CONFIRMED가 된 예매
	}
	
	@GetMapping("/me")
	public ResponseEntity<?> myReservationLists(@AuthenticationPrincipal Long memberId){
		List<ReservationResponse> resvList = rService.getReservationList(memberId);
		return ResponseEntity.ok(resvList);
	}
	
}
