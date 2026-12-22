# VVS 프런트엔드

Vue 3(`<script setup>`) + Vite + vue-router + Pinia + axios + three.js. 구현 지시서와 목업은 `docs/vvs-frontend-brief/`에 있다.

## 실행

```bash
npm install
npm run dev        # 백엔드(localhost:8080)와 함께. /api는 Vite가 넘겨 준다
npm run dev:mock   # 백엔드 없이, 모든 API를 고정 응답으로
npm run build
```

고정 응답 모드의 시연 계정은 `demo@example.com` / `password1`이다.

## 폴더

```
src/
├─ api/          기능별 API 함수 (performances, seats, auth, bookings, ai) + http.js(axios, 토큰, 401)
│  └─ mock/      고정 응답 (실제 함수와 이름·인자·응답이 같다)
├─ stores/       auth, booking(예매 흐름, sessionStorage), chat, toast
├─ composables/  useScheduleInfo, useSeatStatus(5초 갱신), useVenue, useBookingFlow
├─ venue/        좌석 생성기를 부르는 유일한 곳 (venue.js, scene3d.js)
├─ components/   common, seat, view, booking, chat
└─ views/        S01~S07
```

| 화면 | 경로 |
|---|---|
| S01 공연 목록 | `/` |
| S02 공연 상세 | `/performances/:performanceId` |
| S03 좌석 고르기 | `/schedules/:scheduleId/seats?performanceId=&party=&codes=` |
| S04 3D 시야 | `/schedules/:scheduleId/view?performanceId=&party=&codes=` |
| S05 로그인 / 회원가입 | `/login?redirect=` |
| S06 예매 확인(결제 대기) | `/reservations/:reservationId/payment` |
| S07 내 예매 | `/reservations` |

## 좌석 생성기와 3D

- `src/seatview/`: 좌석 생성기(`seatview-generator`의 `src/`)를 폴더째 넣어 둔 곳이다. 이 폴더를 부르는 곳은 `src/venue/`뿐이다.
- `public/venues/woori-art-hall.json`: 장소 설정(공식 3D에서 읽은 좌석 위치 포함). 백엔드 `venue.model_url`이 이 경로를 가리킨다.
- `public/venues/woori-art-hall.env.glb`: 실사 화면용 공식 3D(건물 + 의자, 2.2MB). 설정 JSON 옆의 같은 이름 `.env.glb`를 찾아 읽는다.
- `public/venues/<장소>.json` 9개(아르코, 서울영화센터, CGV 용산 IMAX, 라이브 아레나, KSPO DOME, 창원NC파크, 고척, 대구, 대전): 나머지 장소 설정. DB 씨드는 `docs/seed/`에 있다.
- `public/venues/live-arena.env.glb`(5MB), `kspo-dome.env.glb`(14MB): 두 체육관의 공식 3D. 공식 3D에는 코트 선과 공연 무대가 없어서 `src/venue/scene3d.js`가 설정의 상자를 건물 위에 얹는다.
- 공식 3D가 없고 좌석이 4,000석을 넘는 곳(야구장·축구장)은 실사 화면 대신 기본 화면으로 그린다(의자를 다 자세히 그리면 삼각형이 수백만 개다).
- 좌석이 4,000석을 넘는 곳의 배치도는 구역을 먼저 고르게 한다(`src/components/seat/SeatMap.vue`).
- 근거 등급 설명(왜 그 등급인지, 확인한 것·부족한 것)은 `src/venue/evidenceNotes.js`에 장소별로 적혀 있고 `EvidenceNote.vue`가 공연 상세와 시야 화면에 보여 준다. 설정의 `evidence`를 고치면 같이 고친다.
- `public/venues/people.glb`: 실사 화면의 관객·출연자 모델(1.7MB, Microsoft Rocketbox, MIT). 배포할 때 `people.LICENSE.txt`를 같이 둔다. 없으면 생성기가 코드로 빚은 사람 모양으로 그린다.
- 실사 화면은 후처리(구석 음영, 빛 번짐, 가장자리 어둡게)를 거쳐 그린다(`src/seatview/three/postfx.js`). 기기가 지원하지 않으면 후처리 없이 그린다.
  없거나 못 읽으면 생성기 형상에 실사 질감만 입혀 그린다.
- S03 배치도: 생성기의 평면 좌표에서 2층(발코니)을 1층 아래로 내려 따로 보여 준다(`src/venue/venue.js`의 `seatMapLayout`).
- S04 3D: `three/realistic.js`로 그린다. 공식 3D 건물·의자, 벨벳 질감, 무대 조명, 사람 모양 관객. 화면마다 카메라 둘레 8m 안의 의자만 자세히 그린다.
- 생성기를 고치면(좌석 위치, 설정) `src/seatview/`와 `public/venues/`를 생성기의 최신 파일로 바꿔 넣는다.

## 예매 시작 전 좌석 미리 보기

예매가 아직 열리지 않은 회차(`bookingOpenAt`이 지금보다 뒤)도 S02에서 고를 수 있고, 버튼이 "좌석 미리 보기"로 바뀐다.

- S03, S04는 같은 화면을 쓴다. 회차가 예매 시작 전이면 안내 띠를 보여 주고, S04의 예매 버튼은 시작 시각을 적은 채 잠긴다. 시야 보기와 두 자리 비교는 그대로 된다.
- 예매 시작 전인지는 주소가 아니라 회차의 `bookingOpenAt`으로 판단한다(`useScheduleInfo`의 `notOpen`). 화면을 열어 둔 채 시작 시각이 지나면 버튼이 풀린다.
- 미리 고른 자리는 브라우저 `localStorage`에 회차별로 기억한다(`src/utils/previewPicks.js`). 예매가 열린 뒤 좌석 화면에 처음 들어오면 그 자리를 다시 골라 준다. 서버에는 저장하지 않는다.
- AI 좌석 추천의 회차 고르기에는 예매 시작 전 회차를 넣지 않았다.

## 예매 API

`src/api/bookings.js`. 모두 실제 백엔드를 부른다(`dev:mock`에서만 고정 응답).

| 함수 | API | 쓰는 곳 |
|---|---|---|
| `holdSeats` | `POST /api/schedules/{id}/holds` | S04 "예매하기" |
| `fetchReservation` | `GET /api/reservations/{id}` | S06 화면 내용 |
| `confirmPayment` | `POST /api/reservations/{id}/pay` | S06 "결제 확정" |
| `cancelReservation` | `DELETE /api/reservations/{id}` | S06 "취소하고 좌석으로", S07 예매 취소 |
| `fetchMyReservations` | `GET /api/reservations/me` | S07 목록 |

- 예매 상태는 `PENDING`(결제 대기), `EXPIRED`(선점 시간 지남), `CONFIRMED`(예매 완료), `CANCELLED`(취소됨)이다. S07은 넷을 모두 보여 주고, 결제 대기에는 "결제하기"를 붙였다.
- 예매 응답에 회차 번호가 없다. S06의 "취소하고 좌석으로"는 방금 선점하고 온 경우에만 좌석 화면으로 가고, 새로 고침했거나 S07에서 들어온 경우에는 공연 목록으로 간다.

## 백엔드 코드에 맞춘 것 (지시서·목업과 다른 점)

- **인증:** `Authorization: Bearer` 헤더, 재발급 없음. 내 정보·로그아웃 API가 없어 로그인 응답의 회원 정보를 `localStorage`에 두고, 로그아웃은 토큰만 지운다.
- **공연 상세:** 회차(`/schedules`)와 가격 등급(`/grades`)을 따로 부른다. 응답에 `venue.layout`이 없어 생성기에 넘기지 못한다.
- **좌석 상태:** 좌석마다 `gradeName`, `price`가 들어 있는 배열이다. 공연 정보가 없어 S03·S04 주소에 `performanceId`를 함께 넘긴다.
- **비교 API:** `codes`가 아니라 `seatIds`를 받고 `heightCm`은 받지 않는다. 기준 키는 170cm로 고정해 적었다. 머리 위 여유는 서버 값이 cm라 cm로 보여 준다(목업은 mm).
- **선점:** `POST /holds`가 예매(`reservationId`, `totalPrice`, `heldUntil`)까지 만든다. S06은 예매 번호로 `GET /reservations/{id}`를 불러 그린다.
- **AI:** `POST /api/ai/recommend` 하나다. 조건으로 바로 찾는 API가 없어 "조건 직접 고르기" 폼은 조건을 문장으로 만들어 같은 API로 보낸다. 503 코드가 없어 요청이 실패하면(5xx, 10초 초과) 폼으로 바꾼다.
- **공연 목록:** 장르가 없어 포스터 위 장르 표시는 뺐다.
- **CORS:** 백엔드에 설정이 없어 개발 서버 프록시를 쓴다.

## 팀 확인이 필요한 문구

코드에서 `TODO(문구 확인)`으로 찾는다. S06의 예전 흐름 문구(목업 그대로 둠), 공연 목록의 `CLOSED` 상태, 회차의 "예매 종료"·"매진" 표시.

린트 설정은 넣지 않았다(지시서의 의존성 목록 밖이라 물어본 뒤 넣는다).

## 공연 배치와 구역 평면도

- 좌석이 4,000석을 넘는 곳의 첫 화면은 구역 평면도다(`SeatMap.vue`). 구역 테두리는 좌석 위치에서 바로 그리고, 경기장·코트·무대 윤곽은 생성기의 `focus.mapShapes`를 쓴다. 위층이 아래층과 겹치는 곳이 많아 층을 골라서 본다.
- 체육관 공연 배치(라이브 아레나, KSPO DOME)에서 무대 뒷벽보다 뒤이거나 벽 바로 옆(3m 안)인 자리는 `src/venue/stageRules.js`가 가려내 배치도에서 뺀다. DB에는 좌석이 그대로 있다. 맞추려면 `docs/seed/seat-metrics-update.sql` 맨 아래의 선택 구문을 쓴다.

## 토스 결제

- 흐름: 결제 화면(S06)에서 `POST /api/payments`로 주문 번호·금액을 받고 → 토스 결제 → 토스가 `/payments/success`로 돌려보내면 `POST /api/payments/confirm`으로 승인한다. 승인이 끝나면 내 예매의 완료 안내로 간다. 실패·중단은 `/payments/fail`.
- 키: `.env.example`을 `.env.local`로 복사해 `VITE_TOSS_CLIENT_KEY`에 클라이언트 키를 넣는다. 백엔드 `app.toss.secret-key`와 같은 세트여야 한다. 넣은 뒤 개발 서버를 다시 켠다.
- 키 종류에 따라 방식이 갈린다(`src/payment/toss.js`). `test_gck_`(결제위젯 연동 키)는 결제 화면 안에 결제 수단 칸을 그리고, `test_ck_`(API 개별 연동 키)는 버튼을 누르면 토스 결제창을 띄운다.
- 키가 없으면 토스를 쓰지 않고 예전처럼 모의 결제(`POST /api/reservations/{id}/pay`)로 끝난다. `npm run dev:mock`도 키가 없으면 모의 결제다.
- 토스 SDK는 `https://js.tosspayments.com/v2/standard`를 결제 화면에서 스크립트로 불러온다(npm 의존성 없음).
- 결제한 예매를 취소하면 서버가 토스 환불까지 한다. 환불이 실패하면(502 `REFUND_FAILED`) 예매는 그대로 남고 안내만 띄운다.
