package com.ssafy.seatview.auth.dto;

/** 로그인 성공 응답: { "accessToken": "...", "member": { ... } } */
public record LoginResponse(String accessToken, MemberResponse member) {}