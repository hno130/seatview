package com.ssafy.seatview.auth.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.seatview.auth.dto.LoginRequest;
import com.ssafy.seatview.auth.dto.LoginResponse;
import com.ssafy.seatview.auth.dto.SignupRequest;
import com.ssafy.seatview.auth.service.AuthService;
import com.ssafy.seatview.common.security.JWTProvider;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {
	
	private final AuthService aService;
	
	@PostMapping("/signup")
	public ResponseEntity<?> signup(@Valid @RequestBody SignupRequest signupRequest){
		LoginResponse resp = aService.signup(signupRequest);
		return ResponseEntity.ok(resp);
	}
	
	@PostMapping("/login")
	public ResponseEntity<?> login(@Valid @RequestBody LoginRequest loginRequest){
		LoginResponse resp = aService.login(loginRequest);
		return ResponseEntity.ok(resp);
	}
	

	
}

