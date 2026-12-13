package com.ssafy.seatview.booking.service;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import com.ssafy.seatview.booking.dao.AuthDao;
import com.ssafy.seatview.booking.dto.LoginRequest;
import com.ssafy.seatview.common.security.JWTGenerator;
import com.ssafy.seatview.domain.Member;

import lombok.RequiredArgsConstructor;

@RequiredArgsConstructor
@Service
public class AuthService {
	private final AuthDao aDao;
	private final PasswordEncoder encoder;
	private final JWTGenerator jwtGenerator;
	
	public String login(LoginRequest loginRequest) {
		
		Member member = aDao.findByEmail(loginRequest.getEmail());
		//나중에 exception 던지는 걸로 수정
		if(member == null) {
			return null;
		}
		if(!encoder.matches(loginRequest.getPassword(), member.getPasswordHash())) {
			return null;
		}
		String jwtToken = jwtGenerator.createAccessToken(member);
		return jwtToken;
	}
}
