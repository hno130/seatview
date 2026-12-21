package com.ssafy.seatview.booking.service;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.seatview.booking.dao.ReservationDao;
import com.ssafy.seatview.booking.dto.ReservationDetail;
import com.ssafy.seatview.booking.dto.ReservationResponse;
import com.ssafy.seatview.booking.dto.ReservedSeat;
import com.ssafy.seatview.common.exception.BusinessException;
import com.ssafy.seatview.common.exception.ErrorCode;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class ReservationService {
	private final ReservationDao rDao;
	
	@Transactional(readOnly = true)
	public ReservationResponse getReservationInfo(Long reservationId, Long memberId) {
		
		ReservationDetail d = rDao.findDetail(reservationId);
		
		//예외상황
		if(d == null) {
			throw new BusinessException(ErrorCode.NOT_FOUND, "존재하지 않는 예매정보");
		}
		if(!d.getMemberId().equals(memberId)) {
			throw new BusinessException(ErrorCode.FORBIDDEN, "예매한 회원과 정보 일치하지 않음");
		}
		
		LocalDateTime now = LocalDateTime.now().truncatedTo(ChronoUnit.SECONDS);
		String status = (d.getStatus().equals("PENDING") && d.getExpiresAt().isBefore(now))?d.getStatus():"EXPIRED";
		
		List<ReservedSeat> seatList = rDao.findSeats(reservationId);
		if (seatList.isEmpty()) {
		    // 예매와 좌석은 한 트랜잭션에서 같이 만들어지므로, 여기 오면 데이터가 깨진 것
		    throw new IllegalStateException("예매에 좌석이 없음: reservationId=" + reservationId);
		}
		
		return ReservationResponse.of(d, status, seatList);
	}
	
	@Transactional
	public void cancelReservation(Long reservationId, Long memberId) {
		
	}
}
