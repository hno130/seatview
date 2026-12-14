package com.ssafy.seatview.booking.dto;

import lombok.Data;

@Data
public class SignupRequest {
	private String email;
	private String name;
	private String password;
}
