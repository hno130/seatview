package com.ssafy.seatview.domain;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;

/** price_grade 테이블 한 행 (가격 등급) */
@Getter
@Setter
@NoArgsConstructor
@ToString
public class PriceGrade {

    private Long gradeId;
    private Long performanceId;
    /** VIP, R, S */
    private String name;
    /** 원 */
    private Integer price;
}
