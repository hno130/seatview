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

## 아직 안 되는 것

**좌석 생성기가 저장소에 없다.** 2D 배치도와 3D 시야는 생성기(`seatview-generator`의 `src/`)로 그리게 돼 있다.
`src/seatview/`에 폴더째 복사하고 장소 설정 JSON을 `public/`에 두면 `src/venue/venue.js`가 찾아 쓴다.

- 생성기가 없으면 실제 백엔드 모드에서 S03 배치도와 S04의 3D·자리 고르기 팝업은 안내 문구만 보인다.
- 고정 응답 모드(`dev:mock`)는 흐름 확인용 가짜 배치(`src/api/mock/venue.js`)로 배치도를 그린다. 3D는 그리지 않는다.
- `src/venue/scene3d.js`와 `venue.js`의 생성기 호출부는 지시서의 사용 예시만 보고 썼다. 실행해 본 적이 없으니 생성기를 넣은 뒤 `service-kit/README.md`와 맞춰 봐야 한다.

## 고정 응답으로 돌아가는 API

백엔드(dev)에 아직 없어서 `VITE_USE_MOCK`과 상관없이 항상 고정 응답이다 (`src/api/bookings.js`).

| 함수 | 쓰는 곳 |
|---|---|
| `confirmPayment` | S06 "결제 확정" |
| `releaseHold` | S06 "취소하고 좌석으로" |
| `fetchMyReservations` | S07 목록 |
| `cancelReservation` | S07 예매 취소 |

실제 백엔드로 선점한 뒤 이 넷을 쓰면 서버 상태는 바뀌지 않는다(좌석은 만료 시각까지 `HELD`로 남는다). 내 예매 목록은 브라우저 `sessionStorage`에만 쌓인다.

## 백엔드 코드에 맞춘 것 (지시서·목업과 다른 점)

- **인증:** `Authorization: Bearer` 헤더, 재발급 없음. 내 정보·로그아웃 API가 없어 로그인 응답의 회원 정보를 `localStorage`에 두고, 로그아웃은 토큰만 지운다.
- **공연 상세:** 회차(`/schedules`)와 가격 등급(`/grades`)을 따로 부른다. 응답에 `venue.layout`이 없어 생성기에 넘기지 못한다.
- **좌석 상태:** 좌석마다 `gradeName`, `price`가 들어 있는 배열이다. 공연 정보가 없어 S03·S04 주소에 `performanceId`를 함께 넘긴다.
- **비교 API:** `codes`가 아니라 `seatIds`를 받고 `heightCm`은 받지 않는다. 기준 키는 170cm로 고정해 적었다. 머리 위 여유는 서버 값이 cm라 cm로 보여 준다(목업은 mm).
- **선점:** `POST /holds`가 예매(`reservationId`, `totalPrice`, `heldUntil`)까지 만든다. S06은 이 응답으로 그린다.
- **AI:** `POST /api/ai/recommend` 하나다. 조건으로 바로 찾는 API가 없어 "조건 직접 고르기" 폼은 조건을 문장으로 만들어 같은 API로 보낸다. 503 코드가 없어 요청이 실패하면(5xx, 10초 초과) 폼으로 바꾼다.
- **공연 목록:** 장르가 없어 포스터 위 장르 표시는 뺐다.
- **CORS:** 백엔드에 설정이 없어 개발 서버 프록시를 쓴다.

## 팀 확인이 필요한 문구

코드에서 `TODO(문구 확인)`으로 찾는다. S06의 예전 흐름 문구(목업 그대로 둠), 공연 목록의 `CLOSED` 상태, 회차의 "예매 종료"·"매진" 표시.

린트 설정은 넣지 않았다(지시서의 의존성 목록 밖이라 물어본 뒤 넣는다).
