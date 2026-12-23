package com.ssafy.seatview.auth.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.seatview.auth.dto.MemberResponse;
import com.ssafy.seatview.auth.dto.MemberUpdateRequest;
import com.ssafy.seatview.auth.dto.WithdrawRequest;
import com.ssafy.seatview.auth.service.MemberService;

import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/** 내 정보. 회원 번호는 항상 토큰에서 꺼내므로 남의 정보에는 접근할 수 없다 */
@RestController
@RequestMapping("/api/members/me")
@RequiredArgsConstructor
public class MemberController {

	private final MemberService mService;

	@Operation(summary = "내 정보 조회")
	@GetMapping
	public ResponseEntity<MemberResponse> getMyInfo(@AuthenticationPrincipal Long memberId) {
		return ResponseEntity.ok(mService.getMyInfo(memberId));
	}

	@Operation(summary = "내 정보 수정 (이름, 비밀번호 중 보낸 것만)")
	@PatchMapping
	public ResponseEntity<MemberResponse> update(@AuthenticationPrincipal Long memberId,
												 @Valid @RequestBody MemberUpdateRequest req) {
		return ResponseEntity.ok(mService.update(memberId, req));
	}

	@Operation(summary = "회원 탈퇴 (비밀번호 확인)")
	@DeleteMapping
	public ResponseEntity<Void> withdraw(@AuthenticationPrincipal Long memberId,
										 @Valid @RequestBody WithdrawRequest req) {
		mService.withdraw(memberId, req.getPassword());
		return ResponseEntity.noContent().build();
	}
}
