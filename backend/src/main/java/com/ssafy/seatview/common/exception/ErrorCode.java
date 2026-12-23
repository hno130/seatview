package com.ssafy.seatview.common.exception;

import org.springframework.http.HttpStatus;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

/** README 오류 코드 표. 새 오류가 생기면 README에 먼저 적고 여기에 추가한다 */
@Getter
@RequiredArgsConstructor
public enum ErrorCode {

    INVALID_REQUEST(HttpStatus.BAD_REQUEST, "요청 값 오류"),
    UNAUTHORIZED(HttpStatus.UNAUTHORIZED, "로그인 필요"),
    LOGIN_FAILED(HttpStatus.UNAUTHORIZED, "이메일 또는 비밀번호 불일치"),
    FORBIDDEN(HttpStatus.FORBIDDEN, "접근 권한 없음"),
    NOT_FOUND(HttpStatus.NOT_FOUND, "요청한 정보 없음"),
    METHOD_NOT_ALLOWED(HttpStatus.METHOD_NOT_ALLOWED, "지원하지 않는 요청 방식"),
    DUPLICATE_EMAIL(HttpStatus.CONFLICT, "이메일 중복"),
    ACTIVE_RESERVATION_EXISTS(HttpStatus.CONFLICT, "진행 중인 예매가 있어요. 예매를 취소한 뒤 탈퇴해 주세요"),
    SEAT_UNAVAILABLE(HttpStatus.CONFLICT, "이미 선점된 좌석"),
    HOLD_EXPIRED(HttpStatus.CONFLICT, "선점 시간 만료"),
    HOLD_LIMIT_EXCEEDED(HttpStatus.CONFLICT, "선점 가능 좌석 수 초과"),
    BOOKING_NOT_OPEN(HttpStatus.CONFLICT, "예매 오픈 전"),
    BOOKING_CLOSED(HttpStatus.CONFLICT, "예매 종료"),
    INTERNAL_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "서버 내부 오류"),
    NOT_IMPLEMENTED(HttpStatus.NOT_IMPLEMENTED, "기능 준비 중"),
    ALREADY_PROCESSED(HttpStatus.CONFLICT, "이미 처리된 예매"),
    PAYMENT_AMOUNT_MISMATCH(HttpStatus.BAD_REQUEST, "결제 금액 불일치"),
    PAYMENT_FAILED(HttpStatus.BAD_REQUEST, "결제 승인 실패"),
    REFUND_FAILED(HttpStatus.BAD_GATEWAY, "환불 실패");

    private final HttpStatus status;
    private final String message;
}