package com.ssafy.seatview.booking.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.seatview.booking.dto.PaymentConfirmRequest;
import com.ssafy.seatview.booking.dto.PaymentReadyRequest;
import com.ssafy.seatview.booking.dto.PaymentReadyResponse;
import com.ssafy.seatview.booking.dto.ReservationResponse;
import com.ssafy.seatview.booking.service.PaymentService;
import com.ssafy.seatview.booking.service.ReservationService;

import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/payments")
@RequiredArgsConstructor
public class PaymentController {

    private final PaymentService pService;
    private final ReservationService rService;

    @Operation(summary = "결제 준비 (토스 결제창에 넘길 주문 번호와 금액 발급)")
    @PostMapping
    public ResponseEntity<PaymentReadyResponse> ready(@AuthenticationPrincipal Long memberId,
                                                      @Valid @RequestBody PaymentReadyRequest req) {
        PaymentReadyResponse result = pService.ready(req.reservationId(), memberId);
        return ResponseEntity.status(HttpStatus.CREATED).body(result);
    }

    @Operation(summary = "결제 승인 (토스 successUrl의 paymentKey, orderId, amount)")
    @PostMapping("/confirm")
    public ResponseEntity<ReservationResponse> confirm(@AuthenticationPrincipal Long memberId,
                                                       @Valid @RequestBody PaymentConfirmRequest req) {
        Long reservationId = pService.confirm(memberId, req);
        return ResponseEntity.ok(rService.getReservationInfo(reservationId, memberId));   // CONFIRMED가 된 예매
    }
}
