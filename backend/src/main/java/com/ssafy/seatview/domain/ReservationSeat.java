package com.ssafy.seatview.domain;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;

/** reservation_seat 테이블 한 행 (예매한 좌석) */
@Getter
@Setter
@NoArgsConstructor
@ToString
public class ReservationSeat {

    private Long reservationSeatId;
    private Long reservationId;
    private Long scheduleSeatId;
    /** 예매 당시 가격(원) */
    private Integer price;
}
