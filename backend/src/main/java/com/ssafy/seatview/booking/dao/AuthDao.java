package com.ssafy.seatview.booking.dao;

import org.apache.ibatis.annotations.Mapper;

import com.ssafy.seatview.booking.dto.LoginRequest;
import com.ssafy.seatview.domain.Member;

@Mapper
public interface AuthDao {
	Member findByEmail(String email);
	int insert(Member member);
}
