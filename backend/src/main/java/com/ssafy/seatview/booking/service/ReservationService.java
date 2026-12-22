package com.ssafy.seatview.booking.service;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.seatview.booking.dao.ReservationDao;
import com.ssafy.seatview.booking.dto.ReservationDetail;
import com.ssafy.seatview.booking.dto.ReservationResponse;
import com.ssafy.seatview.booking.dto.ReservedSeat;
import com.ssafy.seatview.common.exception.BusinessException;
import com.ssafy.seatview.common.exception.ErrorCode;
import com.ssafy.seatview.domain.Reservation;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class ReservationService {
	private final ReservationDao rDao;
	/** 결제 후 취소의 환불 단계 (구현: PaymentService) */
	private final RefundHandler refundHandler;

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
		String status = (d.getStatus().equals("PENDING") && d.getExpiresAt().isBefore(now))?"EXPIRED":d.getStatus();
		
		List<ReservedSeat> seatList = rDao.findReservedSeats(reservationId);
		if (seatList.isEmpty()) {
		    // 예매와 좌석은 한 트랜잭션에서 같이 만들어지므로, 여기 오면 데이터가 깨진 것
		    throw new IllegalStateException("예매에 좌석이 없음: reservationId=" + reservationId);
		}
		
		return ReservationResponse.of(d, status, seatList);
	}
	
	@Transactional
	public void cancelReservation(Long reservationId, Long memberId) {
		
		Reservation r = rDao.findForUpdate(reservationId);
		
		//예외상황
		if(r == null) {
			throw new BusinessException(ErrorCode.NOT_FOUND, "존재하지 않는 예매정보");
		}
		if(!r.getMemberId().equals(memberId)) {
			throw new BusinessException(ErrorCode.FORBIDDEN, "예매한 회원과 정보 일치하지 않음");
		}
		
		//결제전 취소, 결제후 취소
		switch(r.getStatus()) {
		  case "CANCELLED" -> { return; }                                      // 이미 취소: 그대로 204
	      case "PENDING"   -> rDao.releaseMySeats(reservationId, memberId, r.getExpiresAt());
	      case "CONFIRMED" -> rDao.unsellSeats(reservationId, memberId);
		}
		
		rDao.deleteReservation(reservationId);

		// 결제 후 취소면 환불. 토스 호출이 있는 단계라 DB 변경 다음, 맨 마지막
		// 환불이 실패하면 예외 하나로 위의 변경까지 전부 롤백된다 (예매 CONFIRMED 그대로)
		if ("CONFIRMED".equals(r.getStatus())) {
			refundHandler.refund(reservationId, "사용자 예매 취소");
		}
	}
	
	// ReservationService
	@Transactional
	public void pay(Long reservationId, Long memberId) {
	    LocalDateTime now = LocalDateTime.now().truncatedTo(ChronoUnit.SECONDS);

	    Reservation r = rDao.findForUpdate(reservationId);            // 예매 행 잠금 (취소와 동시에 와도 하나씩)
	    if (r == null) throw new BusinessException(ErrorCode.NOT_FOUND, "존재하지 않는 예매정보");
	    if (!r.getMemberId().equals(memberId)) throw new BusinessException(ErrorCode.FORBIDDEN);
	    if (!"PENDING".equals(r.getStatus())) throw new BusinessException(ErrorCode.ALREADY_PROCESSED);
	    if (r.getExpiresAt().isBefore(now)) throw new BusinessException(ErrorCode.HOLD_EXPIRED);

	    int sold = rDao.sellSeats(reservationId, memberId, r.getExpiresAt());
	    if (sold != rDao.countSeats(reservationId)) {
	        throw new BusinessException(ErrorCode.HOLD_EXPIRED);       // 일부만 팔리는 일 없이 롤백
	    }
	    rDao.markPaid(reservationId, now);
	}

	@Transactional(readOnly = true)
	public List<ReservationResponse> getReservationList(Long memberId) {
		// TODO Auto-generated method stub
		LocalDateTime now = LocalDateTime.now().truncatedTo(ChronoUnit.SECONDS);
		List<ReservationDetail> resvList = rDao.findAllReservations(memberId);
		List<ReservationResponse> result = new ArrayList<>();
		for(ReservationDetail r : resvList) {
			String status = (r.getStatus().equals("PENDING") && r.getExpiresAt().isBefore(now))?"EXPIRED":r.getStatus();
			List<ReservedSeat> rs = rDao.findReservedSeats(r.getReservationId());
	        if (rs.isEmpty()) {
	            throw new IllegalStateException("예매에 좌석이 없음: reservationId=" + r.getReservationId());
	        }
			result.add(ReservationResponse.of(r, status, rs));
		}
		
		return result;
	}
	
	
}
