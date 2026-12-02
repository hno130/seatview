package com.ssafy.seatview.domain;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;

/** venue 테이블 한 행 (장소) */
@Getter
@Setter
@NoArgsConstructor
@ToString
public class Venue {

    private Long venueId;
    /** 생성기 설정 이름. 예: woori-art-hall */
    private String code;
    private String name;
    /** 생성기 배치 이름. 예: forestage */
    private String layout;
    /** 3D를 그릴 때 읽는 설정 JSON 파일 경로 */
    private String modelUrl;
    /** 근거 등급 A, B, C */
    private String evidenceGrade;
}
