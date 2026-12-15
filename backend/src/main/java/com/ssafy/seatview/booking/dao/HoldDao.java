package com.ssafy.seatview.booking.dao;

import java.time.LocalDateTime;
import java.util.List;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import jakarta.validation.constraints.NotBlank;

@Mapper
public interface HoldDao {

	public int hold(@Param("scheduleId") Long scheduleId, @Param("memberId") Long memberId, @Param("seatCodes") List<String> seatCodes, @Param("heldUntil") LocalDateTime expiresAt);
	public List<String> findUnheld(java.util.List<@NotBlank(message = "좌석 코드 필요") String> seatCodes);

}
