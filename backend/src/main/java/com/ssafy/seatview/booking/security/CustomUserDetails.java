package com.ssafy.seatview.booking.security;

import java.util.Collection;
import java.util.List;

import org.jspecify.annotations.Nullable;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import com.ssafy.seatview.domain.Member;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor
public class CustomUserDetails implements UserDetails {
	private final Member member;

	@Override
	public String getUsername() {
		// TODO Auto-generated method stub
		return member.getEmail();
	}
	
	@Override
	public @Nullable String getPassword() {
		// TODO Auto-generated method stub
		return member.getPasswordHash();
	}
	
	@Override
	public Collection<? extends GrantedAuthority> getAuthorities() {
		// TODO Auto-generated method stub
		return List.of();
	}
	
}
