package com.ssafy.seatview.domain;

import java.math.BigDecimal;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;

/** seat 테이블 한 행 (좌석. 생성기가 만든 고정 정보) */
@Getter
@Setter
@NoArgsConstructor
@ToString
public class Seat {

    private Long seatId;
    private Long venueId;
    /** 층-구역-열-번호. 예: 1F-B-07-21 */
    private String seatCode;
    /** 1F, 2F */
    private String floor;
    /** A~F */
    private String section;
    /** 열. 휠체어석은 WH */
    private String rowLabel;
    private Integer seatNumber;
    /** NORMAL, WHEELCHAIR */
    private String kind;
    /** 무대 중심까지 거리(m) */
    private BigDecimal distanceM;
    /** 고개 돌리는 각도 (+ 오른쪽, - 왼쪽) */
    private BigDecimal headTurnDeg;
    /** 시선 각도 (+ 올려다봄, - 내려다봄) */
    private BigDecimal pitchDeg;
    /** 가림 없이 보이는 비율 0~1 */
    private BigDecimal visibility;
}
