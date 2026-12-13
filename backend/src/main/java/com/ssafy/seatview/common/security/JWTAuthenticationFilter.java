package com.ssafy.seatview.common.security;

import java.io.IOException;
import java.util.List;

import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;

/**
 * 요청마다 Authorization 헤더의 토큰을 검증한다.
 * 유효하면 회원 번호를 SecurityContext에 넣고, 없거나 잘못됐으면 아무것도 넣지 않는다.
 * 어느 경우든 요청을 막지 않는다. 막는 판단은 SecurityConfig의 인가 규칙이 한다.
 *
 * @Component를 붙이지 않는다. 붙이면 Spring Boot가 일반 서블릿 필터로도 등록해서 두 번 돈다.
 * SecurityConfig에서 new로 만들어 등록한다.
 */
@RequiredArgsConstructor
public class JWTAuthenticationFilter extends OncePerRequestFilter {

    private static final String BEARER_PREFIX = "Bearer ";

    private final JWTGenerator jwtGenerator;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        String token = extractToken(request);
        if (token != null) {
            Long memberId = jwtGenerator.getTokenMemberId(token);   // 만료·위조면 null
            if (memberId != null) {
                // principal = 회원 번호. 컨트롤러에서 @AuthenticationPrincipal Long memberId로 받는다.
                Authentication authentication =
                        UsernamePasswordAuthenticationToken.authenticated(memberId, null, List.of());

                // 공식 문서 권장 방식: 빈 context를 새로 만들어 넣는다
                SecurityContext context = SecurityContextHolder.createEmptyContext();
                context.setAuthentication(authentication);
                SecurityContextHolder.setContext(context);
            }
        }

        filterChain.doFilter(request, response);
    }

    /** "Bearer xxx"에서 xxx만 꺼낸다. 헤더가 없거나 형식이 다르면 null */
    private String extractToken(HttpServletRequest request) {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header != null && header.startsWith(BEARER_PREFIX)) {
            return header.substring(BEARER_PREFIX.length());
        }
        return null;
    }
}