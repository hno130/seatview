package com.ssafy.seatview.booking.dto;

import java.time.LocalDateTime;
import java.util.List;

public record HoldResponse(Long reservationId, List<String> seatCodes, int totalPrice, LocalDateTime heldUntil) {}
