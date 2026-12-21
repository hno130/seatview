# 화면별 메모 (목업 캔버스에 붙어 있던 것)

화면마다 부르는 API, 상태, 오류 처리를 적은 메모다. 2026-12-11 명세(v2) 기준이라, 그 뒤에 바뀐 결정은 `FRONTEND_BRIEF.md`의 "명세와 달라진 결정"이 우선한다.

## S01 공연 목록 · F01 (담당: 현호)

목업 파일: `Main.dc.html`


GET /api/performances

공연 카드를 누르면 S02로 간다.
오른쪽 아래 [AI 좌석 추천]은 C01을 연다(S06만 빼고 모든 화면).

다른 상태: 불러오는 중에는 카드 자리에 스켈레톤, 공연이 없으면 "예매할 수 있는 공연이 없어요.", 실패하면 토스트와 [다시 시도].

## S02 공연 상세 · F01 (담당: 현호)

목업 파일: `Detail.dc.html`


GET /api/performances/{performanceId}
회차(startAt, bookingOpenAt, remainingSeats), 가격 등급, 장소 정보(code, name, modelUrl, evidenceGrade)가 함께 온다.

회차를 눌러야 [좌석 고르기]가 켜진다.
예매 시작 전 회차는 "MM/DD HH:mm 오픈"으로 보이고 고를 수 없다.

404 NOT_FOUND이면 안내하고 S01로.
대기열(F11, Could)은 채택하면 이 화면과 S03 사이에 들어간다.

## S03 좌석 고르기 · F02 (담당: 현호)

목업 파일: `Seats.dc.html`


GET /api/schedules/{scheduleId}/seats (5초마다 다시 조회)
좌석 위치는 장소 설정 JSON의 seat.map으로 그린다.

인원은 1~4명(기본 1명). 인원 수만큼 골라야 [N석 시야 보기]가 켜진다.
다 고른 뒤 다른 자리를 누르면 "N석까지 고를 수 있어요" 안내.
인원을 줄이면 나중에 고른 자리부터 풀린다.
휠체어석 12석은 보이되 고를 수 없다(가정값).
챗봇이 추천한 자리는 초록 테두리로 표시한다(Should).

S04로 넘길 때: ?party=4&codes=1F-B-16-20,…

고른 자리가 HELD·SOLD로 바뀌면 그 자리만 풀고 "방금 다른 사람이 골랐어요".

## S04 3D 시야 · F03, F04 (담당: 현호)

목업 파일: `Compare.dc.html`


GET /api/schedules/{scheduleId}/seats/compare?codes=…&heightCm=…
codes 1~4개, heightCm 120~220. 벗어나면 400.

이 화면은 Tweaks의 party로 인원 수를 바꿔 볼 수 있다.

1명 · 단일: 3D 화면 1개, 지표 5종(머리 위 여유는 키 170cm 기준), 예상 시야·근거 등급 배지, [무대 보기], [이 자리 예매하기], 옆에 + 버튼.
1명 · 비교: + 팝업이나 챗봇 [비교에 추가]로 자리를 더한다. 자리별 예매 버튼, [자리 바꾸기], [×].
2~4명 · 묶음: 체크박스 목록. 붙은 자리면 양 끝 둘이 기본 체크. 최대 두 화면. [N석 예매하기 · 합계] 하나, + 는 숨긴다.

드래그하면 눈 위치는 그대로, 시선만 돈다(좌우 ±90°, 상하 −30°~+45°). 두 화면이면 [두 화면 같이 돌리기]가 기본으로 켜져 있다.

[예매하기]: 비로그인이면 S05, 로그인했으면 선점 후 S06, 409면 S03으로.

## S05 로그인 / 회원가입 · F00 (담당: 민우)

목업 파일: `Login.dc.html`


POST /api/auth/login (세션, 가정값)
성공하면 이어서 선점한다(인원 수만큼 한 번에, 전부 아니면 전부).
POST /api/schedules/{scheduleId}/holds
· 201이면 S06으로
· 409 SEAT_UNAVAILABLE이면 토스트 후 S03으로. 못 잡은 자리만 표시하고 나머지는 고른 채로 둔다

POST /api/auth/signup (이메일 100자, 이름 30자까지)

오류: 401 LOGIN_FAILED는 비밀번호 아래, 409 DUPLICATE_EMAIL은 이메일 아래.
(Tweaks: showError로 오류, party로 여러 석 안내 문구)

## S06 예매 확인 · F05, F06 (담당: 민우)

목업 파일: `Confirm.dc.html`


heldUntil 기준으로 남은 시간을 보여 준다(5분, 발표 시연 때는 30초).
여러 석이면 좌석을 모두 나열한다.
이 화면에서는 [AI 좌석 추천] 버튼을 숨긴다.

[결제 확정]: POST /api/reservations → 201이면 S07
[취소하고 좌석으로]나 뒤로 가기: DELETE /api/schedules/{scheduleId}/holds 후 S03

타이머가 0이 되면 [결제 확정]이 꺼지고 "선점 시간이 끝났어요".
409 HOLD_EXPIRED도 같은 안내 후 S03, 401이면 S05.
결제(F12, Could)는 채택하면 확정과 S07 사이에 들어간다.
(Tweaks: showExpired, party, holdSeconds)

## S07 예매 완료 · 내 예매 · F06, F07 (담당: 민우)

목업 파일: `Done.dc.html`


GET /api/reservations/me (예매 시각 최신순, 취소한 예매도 포함)
GET /api/reservations/{reservationId}

[예매 취소]는 확인 창을 거친다.
DELETE /api/reservations/{reservationId} → 204
취소하면 그 자리는 다시 빈 자리가 된다. 이미 취소한 예매를 또 취소하면 400.

예매가 없으면 "아직 예매한 공연이 없어요."와 [공연 보러 가기].
401이면 S05, 남의 예매는 403.
(Tweaks: showEmpty)

## C01 AI 좌석 추천 챗봇 · F09 (담당: 민우, 제안)

목업 파일: `Chat.dc.html`


POST /api/ai/chat
문장에서 조건(키, 거리 선호, 통로, 정면, 최대 가격)만 뽑는다. 10초 안에 응답.
POST /api/schedules/{scheduleId}/recommendations
조건으로 서버가 점수를 계산한다(LLM 없음). 직접 고르기 폼도 이 API를 쓴다.

추천은 최대 3자리. 순위, 좌석·등급·가격, 지표, 이유, 주의할 점.
[시야 보기]는 그 자리로 S04, [비교에 추가]는 S04(1명)에서 지금 자리와 비교.
키를 모르면 170cm 기준이라고 밝힌다. 인원 2명 이상이면 "여러 자리 추천은 준비 중이에요".
회차를 모르는 화면(S01, S02)에서는 회차부터 묻는다.

503 AI_UNAVAILABLE이면 조건 직접 고르기 폼, 429면 "잠시 후 다시 물어봐 주세요".
(Tweaks: showResult, showError)
