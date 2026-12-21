package com.ssafy.seatview.common.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

import jakarta.servlet.http.HttpServletResponse;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, JWTProvider jwtGenerator) throws Exception {
        http
            // 세션·폼 로그인을 쓰지 않는 토큰 방식이라 꺼 둔다
            .csrf(AbstractHttpConfigurer::disable)
            .formLogin(AbstractHttpConfigurer::disable)
            .httpBasic(AbstractHttpConfigurer::disable)
            .logout(AbstractHttpConfigurer::disable)
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))

            // 공개 API만 적고, 나머지는 모두 로그인 필요
            .authorizeHttpRequests(auth -> auth
                // 오류 응답 경로 
                .requestMatchers("/error").permitAll()
                // swagger 관련 설정
                .requestMatchers("/swagger-ui.html", "/swagger-ui/**", "/v3/api-docs/**").permitAll()
                // 민우: 회원가입, 로그인
                .requestMatchers(HttpMethod.POST, "/api/auth/signup", "/api/ai/**", "/api/auth/login").permitAll()
                // 현호: 공연·좌석 조회 
                .requestMatchers(HttpMethod.GET,
                		"/api/ai/**",
                        "/api/performances",
                        "/api/performances/*",
                        "/api/performances/*/schedules",
                        "/api/performances/*/grades",
                        "/api/schedules/*/seats",
                        "/api/schedules/*/seats/compare").permitAll()
                .anyRequest().authenticated())

            // 로그인이 필요한 API에 회원 정보가 없으면 401을 우리 오류 형식으로 보낸다
            .exceptionHandling(e -> e.authenticationEntryPoint((request, response, ex) -> {
                response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                response.setCharacterEncoding("UTF-8");
                response.getWriter().write("{\"code\":\"UNAUTHORIZED\",\"message\":\"로그인이 필요해요.\"}");
            }))

            // 인가 판단보다 앞에서 토큰을 읽도록 끼워 넣는다
            .addFilterBefore(new JWTAuthenticationFilter(jwtGenerator),
                    UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    /** 회원가입 때 비밀번호를 해시로 바꾸고, 로그인 때 비교한다 (AuthService가 주입받는다) */
    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
    
    @Bean
    AuthenticationManager authenticationManager(UserDetailsService userDetailsService,
                                                PasswordEncoder passwordEncoder) {
        DaoAuthenticationProvider provider = new DaoAuthenticationProvider(userDetailsService);
        provider.setPasswordEncoder(passwordEncoder);
        return new ProviderManager(provider);
    }
    
}