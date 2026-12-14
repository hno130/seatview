package com.ssafy.seatview.booking.service;

import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.seatview.booking.dao.AuthDao;
import com.ssafy.seatview.booking.dto.LoginRequest;
import com.ssafy.seatview.booking.dto.LoginResponse;
import com.ssafy.seatview.booking.dto.MemberResponse;
import com.ssafy.seatview.booking.dto.SignupRequest;
import com.ssafy.seatview.booking.security.CustomUserDetails;
import com.ssafy.seatview.common.exception.BusinessException;
import com.ssafy.seatview.common.exception.ErrorCode;
import com.ssafy.seatview.common.security.JWTProvider;
import com.ssafy.seatview.domain.Member;

import lombok.RequiredArgsConstructor;

@RequiredArgsConstructor
@Service
public class AuthService {
	// Spring Security에서 인증(authentication) 과정을 담당하는 핵심 인터페이스
	private final AuthenticationManager authManager;
	// JWT 토큰 생성 및 검증
	private final JWTProvider jwtProvider;
	private final AuthDao aDao;
	private final PasswordEncoder encoder;
	
	
	/* login 담당 서비스
	 * 1. UsernamePasswordAuthenticationToken = 로그인 요청 정보(email, password)를 담은 미인증 토큰  
	 * 2. 해당 토큰에 대한 인증절차를 authManager가 진행
	 * 2-1. CustomUserDetailsService에서 위 토큰의 email을 통해 찾은 member 정보를 CustomUserDetails에 담아 반환
	 * 2-2. CustomUserDetails의 passwordHash()와 위 토큰의 password(입력값)를 encoder를 통해 비교
	 * 3. 인증 성공 시 member 정보를 principal(=토큰 식별자)에 담은 새로운 토큰(=result)을 반환
	 * 4. 인증 실패 시 Exception Throw
	 */
	public LoginResponse login(LoginRequest loginRequest) {
		Authentication result;
		
		try {
			UsernamePasswordAuthenticationToken token = UsernamePasswordAuthenticationToken.unauthenticated(loginRequest.getEmail(), loginRequest.getPassword());
			result = authManager.authenticate(token);
		}catch(AuthenticationException e){
			throw new BusinessException(ErrorCode.LOGIN_FAILED);
		}
		
		Member member = ((CustomUserDetails)result.getPrincipal()).getMember();
		return new LoginResponse(jwtProvider.createAccessToken(member), MemberResponse.from(member));
	}
	
	@Transactional
	public LoginResponse signup(SignupRequest signupRequest) {
		String email = signupRequest.getEmail();
		if(aDao.findByEmail(email) != null) {
			throw new BusinessException(ErrorCode.DUPLICATE_EMAIL);
		}
		
		String name = signupRequest.getName();
		String passwordHash = encoder.encode(signupRequest.getPassword());
		
		Member member = new Member();
		member.setEmail(email);
		member.setPasswordHash(passwordHash);
		member.setName(name);
		
		aDao.insert(member);
		
		return new LoginResponse(jwtProvider.createAccessToken(member), MemberResponse.from(member));
	}
}
