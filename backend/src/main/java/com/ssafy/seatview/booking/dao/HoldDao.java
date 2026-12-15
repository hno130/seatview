package com.ssafy.seatview.booking.dao;

import java.time.LocalDateTime;
import java.util.List;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.seatview.domain.Schedule;
import com.ssafy.seatview.domain.ScheduleSeat;

import jakarta.validation.constraints.NotBlank;

@Mapper
public interface HoldDao {
	
	public Schedule findSchedule(Long scheduleId);
	
	public List<String> findSeats(@Param("scheduleId") Long scheduleId,
								  @Param("seatCodes") List<String> seatCodes);

	public int countMyHolds(@Param("scheduleId") Long scheduleId,
							@Param("memberId") Long memberId);
	
	public int hold(@Param("scheduleId") Long scheduleId, 
				    @Param("memberId") Long memberId, 
				    @Param("seatCodes") List<String> seatCodes, 
				    @Param("heldUntil") LocalDateTime expiresAt);
	
	public List<String> findUnheld(@Param("scheduleId") Long scheduleId, 
		    					   @Param("memberId") Long memberId, 
		    					   @Param("seatCodes") List<String> seatCodes, 
		    					   @Param("heldUntil") LocalDateTime expiresAt);

	public ScheduleSeat getMyHolds(@Param("memberId") Long memberId);
	
	public void release(@Param("scheduleId") Long scheduleId,
					    @Param("memberId") Long memberId,
					    @Param("seatCodes") List<String> seatCodes);
}
