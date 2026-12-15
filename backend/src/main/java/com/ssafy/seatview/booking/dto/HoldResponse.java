package com.ssafy.seatview.booking.dto;

import java.time.LocalDateTime;
import java.util.List;

public record HoldResponse(List<String> seatCodes, LocalDateTime heldLimitTime) {}
