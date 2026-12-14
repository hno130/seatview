package com.ssafy.seatview.common.exception;

import java.util.List;

import lombok.Getter;

/** 서비스에서 규칙 위반을 알릴 때 던진다. RuntimeException이라 @Transactional 안에서 던지면 롤백된다 */
@Getter
public class BusinessException extends RuntimeException {

    private final ErrorCode errorCode;
    /** SEAT_UNAVAILABLE일 때 못 잡은 좌석. 나머지는 null */
    private final List<String> seatCodes;

    public BusinessException(ErrorCode errorCode) {
        this(errorCode, errorCode.getMessage(), null);
    }
    
    public BusinessException(ErrorCode errorCode, String message) {
        this(errorCode, message, null);
    }
    
    public BusinessException(ErrorCode errorCode, List<String> seatCodes) {
    	this(errorCode, errorCode.getMessage(), seatCodes);
    }
    
    //위의 세 생성자들이 여기로 옮
    public BusinessException(ErrorCode errorCode, String message, List<String> seatCodes) {
        super(message);
        this.errorCode = errorCode;
        this.seatCodes = seatCodes;
    }
}