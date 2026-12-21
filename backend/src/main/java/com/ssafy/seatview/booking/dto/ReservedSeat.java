package com.ssafy.seatview.booking.dto;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class ReservedSeat {
    private String seatCode;
    private String floor;
    private String section;
    private String rowLabel;
    private Integer seatNumber;
    private String gradeName;
    private Integer price;
}
