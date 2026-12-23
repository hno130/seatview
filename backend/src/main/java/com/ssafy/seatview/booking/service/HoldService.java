package com.ssafy.seatview.booking.service;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.seatview.booking.dao.HoldDao;
import com.ssafy.seatview.booking.dao.ReservationDao;
import com.ssafy.seatview.booking.dto.HeldSeatInfo;
import com.ssafy.seatview.booking.dto.HoldRequest;
import com.ssafy.seatview.booking.dto.HoldResponse;
import com.ssafy.seatview.booking.dto.SeatReference;
import com.ssafy.seatview.common.exception.BusinessException;
import com.ssafy.seatview.common.exception.ErrorCode;
import com.ssafy.seatview.domain.Reservation;
import com.ssafy.seatview.domain.Schedule;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Slf4j
@Service
@RequiredArgsConstructor
public class HoldService {
	
	private final HoldDao bDao;
	private final ReservationDao rDao;
	
	@Value("${app.hold.max-seats}")
	private long max_seats;
	
	@Value("${app.hold.max-seconds}")
	private long max_seconds;
	
	/* 예외상황
	 * 1. 예매하려는 회차가 존재하지 않는 회차일 때
	 * 2. 존재하지 않는 좌석코드가 요청됐을 때
	 * 3. 예매오픈일 이전의 회차를 예매하려 할 때
	 * 4. 최대좌석 수를 넘어 선점하려고 할 때
	 * 5. 선점요청이 들어온 좌석이 일부 선점불가능할 때
	 * 6. 데드락  
	 */
	
	/* 선점 방법
	 * 1. UPDATE문은 단순히 영향받은 row의 개수만 돌려준다.
	 * 2. 그렇기 때문에 선점만료시간(=expiresAt)을 해당 메소드에서 계산하여, Dao와 컨트롤러에 넘겨줄 수 있도록 한다.
	 * 3. UPDATE 이후 영향을 받은 row의 개수, 즉 선점된 좌석개수(=heldCnt)가 요청됐던 좌석개수(=holdRequest)와 다르면 선점은 실패한 것이다.
	 * 4. row 개수가 같다면, 좌석 선점(=예매)는 정상완료된 것이다.
	 */
	/* 예매(=reservation) 생성
	 * 
	 */
	@Transactional
	public HoldResponse hold(Long scheduleId, Long memberId, List<String> seatCodes) {
		
		//중복 제거
		seatCodes = seatCodes.stream().distinct().toList();
		//현재 회원 행을 FOR UPDATE로 잠금처리 => 같은 회원 선점 요청 직렬화
		bDao.lockMember(memberId);
		
		LocalDateTime now = LocalDateTime.now().truncatedTo(ChronoUnit.SECONDS);
		LocalDateTime heldUntil = now.plusSeconds(max_seconds);
		
		Schedule schedule = bDao.findSchedule(scheduleId);
		
		//예외상황 1, 3
		if(schedule == null) {
			throw new BusinessException(ErrorCode.NOT_FOUND, "해당 회차는 존재하지 않습니다.");
		} else if(now.isBefore(schedule.getBookingOpenAt())) {
			throw new BusinessException(ErrorCode.BOOKING_NOT_OPEN);
		} else if(now.isAfter(schedule.getStartAt())){
			throw new BusinessException(ErrorCode.BOOKING_CLOSED);
		}
		
		//예외상황 2
		List<SeatReference> found = bDao.findSeats(scheduleId, seatCodes);
		Set<String> foundCodes = found.stream().map(SeatReference::getSeatCode).collect(Collectors.toSet());
		List<String> notExist = seatCodes.stream().filter(sc -> !foundCodes.contains(sc)).toList();
		if(!notExist.isEmpty())
			throw new BusinessException(ErrorCode.NOT_FOUND, "존재하지 않는 좌석입니다", notExist);
		
		List<Long> seatIds = found.stream().map(SeatReference::getSeatId).toList();
		
		//예외상황 4
		int curCount = bDao.countMyHolds(scheduleId, memberId);
		if(curCount + seatCodes.size() > max_seats) {
			throw new BusinessException(ErrorCode.HOLD_LIMIT_EXCEEDED);
		}
		
		//좌석 선점
		int heldCnt;
		try{
			heldCnt = bDao.hold(scheduleId, memberId, seatIds, heldUntil); 
		}catch(PessimisticLockingFailureException e) {
			log.warn("선점 중 잠금 충돌: scheduleId={}, codes={}", scheduleId, seatIds);
		    throw new BusinessException(ErrorCode.SEAT_UNAVAILABLE);
		}
		
		//예외상황 5
		if(heldCnt != seatCodes.size()) {
			List<String> unheldSeats = bDao.findUnheld(scheduleId, memberId, seatIds, heldUntil);
			throw new BusinessException(ErrorCode.SEAT_UNAVAILABLE, unheldSeats);
		}
		
		//예매(=reservation) 생성
		List<HeldSeatInfo> seats = rDao.findHeldSeats(scheduleId, memberId, seatIds, heldUntil);
	    int totalPrice = seats.stream().mapToInt(HeldSeatInfo::getPrice).sum();
		
	    Reservation reservation = new Reservation();
	    reservation.setMemberId(memberId);
	    reservation.setScheduleId(scheduleId);
	    reservation.setTotalPrice(totalPrice);
	    reservation.setReservedAt(now);
	    reservation.setExpiresAt(heldUntil);
	    
	    int resvResult = rDao.makeReservation(reservation);
	    int resvSeatsResult = rDao.makeResvSeats(reservation.getReservationId(), seats);
	    
	    return new HoldResponse(reservation.getReservationId(), seatCodes, totalPrice, heldUntil);
	}
	
}
