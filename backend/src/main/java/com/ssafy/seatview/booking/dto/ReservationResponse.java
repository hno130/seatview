package com.ssafy.seatview.booking.dto;

import java.time.LocalDateTime;
import java.util.List;

public record ReservationResponse(Long reservationId,
        						  String status,
        						  String performanceTitle,
        						  String venueName,
        						  LocalDateTime startAt,
        						  LocalDateTime expiresAt,
        						  int totalPrice,
        						  List<ReservedSeat> seats) {

	public static ReservationResponse of(ReservationDetail d, String status, List<ReservedSeat> seats) {
		return new ReservationResponse(d.getReservationId(), status, d.getPerformanceTitle(),
									   d.getVenueName(), d.getStartAt(), d.getExpiresAt(), d.getTotalPrice(), seats);
	}
}
