package com.ssafy.seatview.booking.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.seatview.booking.dto.LoginRequest;
import com.ssafy.seatview.booking.dto.LoginResponse;
import com.ssafy.seatview.booking.service.AuthService;
import com.ssafy.seatview.common.security.JWTProvider;

import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {
	
	private final AuthService aService;
	
	@PostMapping("/login")
	public ResponseEntity<?> login(@RequestBody LoginRequest loginRequest){
		LoginResponse resp = aService.login(loginRequest);
		return ResponseEntity.ok(resp);
	}
}

