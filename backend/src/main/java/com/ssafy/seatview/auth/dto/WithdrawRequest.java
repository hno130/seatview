package com.ssafy.seatview.auth.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;
import lombok.ToString;

/** DELETE /api/members/me 요청. 본인 확인용 비밀번호 */
@Data
public class WithdrawRequest {

	@NotBlank(message = "비밀번호를 입력해 주세요")
	@ToString.Exclude
	private String password;
}
