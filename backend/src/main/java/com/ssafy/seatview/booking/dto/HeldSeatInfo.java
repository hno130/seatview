package com.ssafy.seatview.booking.dto;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** 방금 선점한 좌석 한 줄 (reservation_seat에 넣을 값) */
@Getter
@Setter
@NoArgsConstructor
public class HeldSeatInfo {
    private Long scheduleSeatId;
    private String seatCode;
    private Integer price;
}