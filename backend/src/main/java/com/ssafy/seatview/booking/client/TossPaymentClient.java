package com.ssafy.seatview.booking.client;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * 토스페이먼츠 코어 API (결제 승인, 결제 취소).
 *
 * 실패하면 두 종류의 예외가 나간다.
 * - RestClientResponseException: 토스가 거절 응답을 줌 (본문은 {"code": "...", "message": "..."})
 * - ResourceAccessException: 시간 초과 등으로 응답을 못 받음 (처리됐는지 모름)
 */
@Component
public class TossPaymentClient {

    private final RestClient restClient;

    // 기본값을 빈 문자열로 둬서 키가 없는 PC에서도 서버는 뜬다 (토스 호출만 401로 실패)
    public TossPaymentClient(@Value("${app.toss.secret-key:}") String secretKey) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(30));
        // 시크릿 키 뒤에 콜론을 붙여 base64로 인코딩 (토스 규칙)
        String basic = Base64.getEncoder()
                .encodeToString((secretKey + ":").getBytes(StandardCharsets.UTF_8));
        this.restClient = RestClient.builder()
                .baseUrl("https://api.tosspayments.com")
                .defaultHeader(HttpHeaders.AUTHORIZATION, "Basic " + basic)
                .requestFactory(factory)
                .build();
    }

    /** 결제 승인. 이 호출이 성공해야 실제로 돈이 나간다 */
    public void confirm(String paymentKey, String orderId, int amount) {
        restClient.post()
                .uri("/v1/payments/confirm")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("paymentKey", paymentKey, "orderId", orderId, "amount", amount))
                .retrieve()
                .toBodilessEntity();
    }

    /** 결제 전액 취소 (환불) */
    public void cancel(String paymentKey, String reason) {
        restClient.post()
                .uri("/v1/payments/{paymentKey}/cancel", paymentKey)
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("cancelReason", reason))
                .retrieve()
                .toBodilessEntity();
    }
}
