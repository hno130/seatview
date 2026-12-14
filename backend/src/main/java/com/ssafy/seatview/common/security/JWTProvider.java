package com.ssafy.seatview.common.security;

import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.Map;

import javax.crypto.SecretKey;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.ssafy.seatview.domain.Member;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.Jws;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.JwtParser;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import lombok.extern.slf4j.Slf4j;

@Component
@Slf4j
public class JWTProvider {
	private final long accessExpMin;
	private final SecretKey key;
	private final JwtParser jwtParser;
	
	
	public JWTProvider(@Value("${app.jwt.validity-minutes}") long accessExpMin,
			   @Value("${app.jwt.secret}") String secretString) {
		this.accessExpMin = accessExpMin;
		this.key = Keys.hmacShaKeyFor(secretString.getBytes(StandardCharsets.UTF_8));
		jwtParser = Jwts.parser().verifyWith(this.key).build();
	}
	
	public String createAccessToken(Member member) {
		//role이 없기 때문에 없이 생성하기만 하는걸로
		 return create(String.valueOf(member.getMemberId()), accessExpMin, Map.of("email", member.getEmail(), "name", member.getName()));
	}
	
	//jwt 토큰 발행
	public String create(String subject, long expireMin, Map<String, Object> claims) {
		Date expireDate = new Date(System.currentTimeMillis() + 1000 * 60 * expireMin);
		String jwt = Jwts.builder().subject(subject)
								   .claims(claims)
								   .expiration(expireDate)
								   .signWith(key)
								   .compact();
		return jwt;
	}
	
	//토큰 검증 및 토큰 정보 반환
	public Claims getClaims(String jwt) {
		try {
			return jwtParser.parseSignedClaims(jwt).getPayload();
		}catch(ExpiredJwtException e) {
			System.out.println("만료된 토큰 : " + e.getMessage());
			return null;
		}catch(JwtException | IllegalArgumentException e) {
			System.out.println("잘못된 토큰 : " + e.getMessage());
			return null;
		}
	}
	
	// JWT 토큰의 memberID 정보 추출
	// 필터에서 사용하는 파트
	public Long getMemberId(String jwt) {
	    Claims claims = getClaims(jwt);
	    if (claims == null) return null;
	    try {
	        return Long.valueOf(claims.getSubject());
	    } catch (NumberFormatException e) {   // sub가 숫자가 아닌 토큰
	        return null;
	    }
	}
}
