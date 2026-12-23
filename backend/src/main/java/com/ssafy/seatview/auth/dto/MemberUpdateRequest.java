package com.ssafy.seatview.auth.dto;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;
import lombok.ToString;

/** PATCH /api/members/me 요청. 바꿀 것만 보낸다 (안 보낸 값은 null이고 그대로 둔다) */
@Data
public class MemberUpdateRequest {

	@Size(max = 30, message = "이름은 30자까지 입력할 수 있어요")
	@Pattern(regexp = "(?s).*\\S.*", message = "이름을 입력해 주세요")
	private String name;

	/** newPassword를 보낼 때만 필요 */
	@ToString.Exclude
	private String currentPassword;

	@Size(min = 8, max = 64, message = "비밀번호는 8자 이상 64자 이하로 입력해 주세요")
	@Pattern(regexp = "(?s).*\\S.*", message = "새 비밀번호를 입력해 주세요")
	@ToString.Exclude
	private String newPassword;
}
