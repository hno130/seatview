package com.ssafy.seatview.browse.service;

import java.util.List;

import org.springframework.stereotype.Service;

import com.ssafy.seatview.browse.dao.PriceGradeMapper;
import com.ssafy.seatview.domain.PriceGrade;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class PriceGradeService {
	private final PriceGradeMapper priceGradeMapper;
	
	public List<PriceGrade> getPriceGrade(long performanceid){	
		return priceGradeMapper.findById(performanceid);
	}
}
