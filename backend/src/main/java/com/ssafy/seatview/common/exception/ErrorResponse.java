package com.ssafy.seatview.common.exception;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;

/** 오류 응답 본문: { "code": "...", "message": "..." } (seatCodes는 있을 때만) */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ErrorResponse(String code, String message, List<String> seatCodes) {

    public static ErrorResponse of(ErrorCode errorCode, String message) {
        return new ErrorResponse(errorCode.name(), message, null);
    }

    public static ErrorResponse of(ErrorCode errorCode) {
        return of(errorCode, errorCode.getMessage());
    }
}