package com.ssafy.seatview.booking.dto;

import org.apache.commons.lang3.builder.ToStringExclude;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class SignupRequest {
	
	@NotBlank @Email
	private String email;
	
	@NotBlank
	private String name;
	
	@NotBlank @Size(min = 8, max = 64)
	@ToStringExclude
	private String password;
}
