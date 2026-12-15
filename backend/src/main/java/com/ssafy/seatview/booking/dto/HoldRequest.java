package com.ssafy.seatview.booking.dto;

import java.util.List;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class HoldRequest {
	@NotEmpty(message = "좌석 선택 필요")
	@Size(max = 4)
	List<@NotBlank(message = "좌석 코드 필요") String> seatCodes;
}
