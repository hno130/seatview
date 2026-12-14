package com.ssafy.seatview.booking.security;

import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

import com.ssafy.seatview.booking.dao.AuthDao;
import com.ssafy.seatview.common.exception.BusinessException;
import com.ssafy.seatview.common.exception.ErrorCode;
import com.ssafy.seatview.domain.Member;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class CustomUserDetailsService implements UserDetailsService{
	
	private final AuthDao aDao;
	
	@Override
	public UserDetails loadUserByUsername(String email) throws BusinessException {
		Member member = aDao.findByEmail(email);
		if(member == null) {
			throw new BusinessException(ErrorCode.NOT_FOUND);
		}
		return new CustomUserDetails(member);
	}
	
}
