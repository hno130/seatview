package com.ssafy.seatview.booking.dao;

import java.time.LocalDateTime;
import java.util.List;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.seatview.booking.dto.HeldSeatInfo;
import com.ssafy.seatview.booking.dto.ReservationDetail;
import com.ssafy.seatview.booking.dto.ReservedSeat;
import com.ssafy.seatview.domain.Reservation;

@Mapper
public interface ReservationDao {

    List<HeldSeatInfo> findHeldSeats(@Param("scheduleId") Long scheduleId,
                                     @Param("memberId") Long memberId,
                                     @Param("seatCodes") List<String> seatCodes,
                                     @Param("heldUntil") LocalDateTime heldUntil);
    
    int makeReservation(Reservation reservation);
    
    int makeResvSeats(@Param("reservationId")Long reservationId, 
    				  @Param("seats") List<HeldSeatInfo> seats);
    
    ReservationDetail findDetail(Long reservationId);
    
    List<ReservedSeat> findReservedSeats(Long reservationId);
    
    Reservation findForUpdate(@Param("reservationId") Long reservationId);
    
    void deleteReservation(@Param("reservationId") Long reservationId);
    
    void releaseMySeats(@Param("reservationId") Long reservationId,
    					@Param("memberId") Long memberId,
    					@Param("expiresAt") LocalDateTime expiresAt);
    
    void unsellSeats(@Param("reservationId") Long reservationId,
    				 @Param("memberId") Long memberId);
    
 
    int sellSeats(@Param("reservationId") Long reservationId, 
    			  @Param("memberId") Long memberId,
                  @Param("expiresAt") LocalDateTime expiresAt);
    
    int countSeats(@Param("reservationId") Long reservationId);
    
    int markPaid(@Param("reservationId") Long reservationId, 
    			 @Param("now") LocalDateTime now);

	List<ReservationDetail> findAllReservations(Long memberId);
    
}