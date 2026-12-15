package com.ssafy.seatview.auth.dao;

import org.apache.ibatis.annotations.Mapper;

import com.ssafy.seatview.auth.dto.LoginRequest;
import com.ssafy.seatview.domain.Member;

@Mapper
public interface AuthDao {
	Member findByEmail(String email);
	int insert(Member member);
}
