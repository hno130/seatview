package com.ssafy.seatview.common.config;

import org.springframework.context.annotation.Configuration;

import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.enums.SecuritySchemeType;
import io.swagger.v3.oas.annotations.info.Info;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.security.SecurityScheme;

/**
 * Swagger 화면 설정.
 * 오른쪽 위 [Authorize]에 로그인 응답의 accessToken을 넣으면, 이후 요청에 Authorization: Bearer 토큰이 붙는다.
 */
@Configuration
@OpenAPIDefinition(
        info = @Info(title = "VVS API", description = "좌석 시야 비교 예매 서비스 API", version = "v1"),
        security = @SecurityRequirement(name = "BearerAuth"))
@SecurityScheme(name = "BearerAuth", type = SecuritySchemeType.HTTP, scheme = "bearer", bearerFormat = "JWT")
public class SwaggerConfig {
}