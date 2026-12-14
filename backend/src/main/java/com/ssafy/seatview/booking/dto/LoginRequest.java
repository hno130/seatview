package com.ssafy.seatview.booking.dto;

import org.apache.commons.lang3.builder.ToStringExclude;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class LoginRequest {
	@NotBlank @Email
	private String email;
	
	@NotBlank @ToStringExclude
	private String password;
}
