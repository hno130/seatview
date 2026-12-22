# 장소 데이터 (venue, seat 씨드)

새 장소 9곳의 DB 씨드예요. 우리금융아트홀은 이미 DB에 있어서 뺐어요.

## 넣는 순서

1. `seed-<장소>.sql` 9개: `venue` 1행과 `seat` 좌석 수만큼의 행을 넣어요. 좌석마다 지표 5개(거리, 고개 돌림, 시선 각도, 가림 없이 보이는 비율, 앞사람 머리 위 여유)가 들어 있어요.
2. `demo-performances.sql`: 장소마다 시연용 공연·가격 등급·회차·회차 좌석을 하나씩 만들어요. 필요 없으면 건너뛰어도 돼요.

| 파일 | 장소 | 배치 | 좌석 수 | 근거 등급 |
|---|---|---|---|---|
| `seed-arko-main-hall.sql` | 아르코예술극장 대극장 | 기본 | 600 | B |
| `seed-seoul-film-center-1.sql` | 서울영화센터 1관 | 기본 | 166 | C |
| `seed-cgv-yongsan-imax.sql` | CGV 용산아이파크몰 IMAX | 기본 | 624 | C |
| `seed-live-arena.sql` | 티켓링크 라이브 아레나 | 공연(남쪽 무대) | 3,742 | A |
| `seed-kspo-dome.sql` | KSPO DOME | 공연(서쪽 끝 무대) | 12,583 | A |
| `seed-nc-park.sql` | 창원NC파크 | 기본 | 9,042 | B |
| `seed-gocheok-skydome.sql` | 고척스카이돔 | 기본 | 17,263 | B |
| `seed-daegu-im-bank-park.sql` | 대구iM뱅크파크 | 기본 | 12,456 | B |
| `seed-daejeon-wc.sql` | 대전월드컵경기장 | 기본 | 25,010 | B |

## 알아 둘 점

- `venue.model_url`은 `/venues/<장소>.json`이에요. 프론트의 `frontend/public/venues/`에 같은 이름의 파일이 있어야 해요. 좌석 코드는 그 파일을 좌석 생성기로 펼친 것과 같아요.
- 씨드 파일은 좌석 생성기의 `scripts/export-seed-sql.mjs --clearance`로 만들었어요. 손으로 고치지 말고 설정 파일을 고친 뒤 다시 만들어요.
- `seat.clearance_cm` 열이 있어야 해요(백엔드 좌석 비교 매퍼가 읽는 열).
- `demo-performances.sql`은 백엔드 매퍼에 나오는 표·열 이름만 보고 썼고, 실제 DB에서 실행해 보지 못했어요. 필수 열이 더 있으면 그 열을 더해야 해요.
- 라이브 아레나와 KSPO DOME은 공연 배치(무대 + 플로어석)로 뽑았어요. 경기 배치가 필요하면 `--layout sports`로 다시 뽑아요.
