package com.ssafy.seatview.ai.dto;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@JsonIgnoreProperties(ignoreUnknown = true)
public class SeatPreference {
	private Integer budgetMax;
	private Integer count;
	private Boolean together;
	private String floor;
	private List<String> sections;
	private String priority;
	private Integer heightCm;
}
