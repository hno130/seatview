-- 새 장소 9곳에 시연용 공연·회차·가격 등급·회차 좌석을 하나씩 만든다.
-- 먼저 seed-<장소>.sql 9개를 넣은 뒤 실행한다(venue, seat 행이 있어야 한다).
-- 주의: 표와 열 이름은 백엔드 매퍼(XML)에 나오는 것만 보고 썼다. DDL을 보지 못해서,
--       매퍼에 안 나오는 필수 열(NOT NULL, 기본값 없음)이 있으면 그 열을 더해야 한다. 실행해 보지 못했다.
-- 가격 등급: 무대·경기장 가운데에서 가까운 30%는 VIP, 다음 40%는 R, 나머지는 S (seat.distance_m 기준).

-- arko-main-hall
START TRANSACTION;
SET @venue_id = (SELECT venue_id FROM venue WHERE code = 'arko-main-hall');
INSERT INTO performance (venue_id, title, poster_url, description, running_minutes)
VALUES (@venue_id, '현대무용 〈숨의 모양〉', NULL, '시연용으로 만든 가짜 일정이에요.', 80);
SET @performance_id = LAST_INSERT_ID();
INSERT INTO price_grade (performance_id, name, price) VALUES
  (@performance_id, 'VIP', 110000), (@performance_id, 'R', 88000), (@performance_id, 'S', 55000);
INSERT INTO schedule (performance_id, start_at, booking_open_at)
VALUES (@performance_id, TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 9 DAY), '19:00:00'), TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 5 DAY), '10:00:00'));
SET @schedule_id = LAST_INSERT_ID();
INSERT INTO schedule_seat (schedule_id, seat_id, grade_id, status)
SELECT @schedule_id, t.seat_id,
       (SELECT pg.grade_id FROM price_grade pg
         WHERE pg.performance_id = @performance_id
           AND pg.name = CASE WHEN t.tile <= 3 THEN 'VIP' WHEN t.tile <= 7 THEN 'R' ELSE 'S' END),
       'AVAILABLE'
  FROM (SELECT s.seat_id, NTILE(10) OVER (ORDER BY s.distance_m) AS tile
          FROM seat s WHERE s.venue_id = @venue_id AND s.kind = 'NORMAL') t;
COMMIT;

-- seoul-film-center-1
START TRANSACTION;
SET @venue_id = (SELECT venue_id FROM venue WHERE code = 'seoul-film-center-1');
INSERT INTO performance (venue_id, title, poster_url, description, running_minutes)
VALUES (@venue_id, '독립영화 특별 상영전', NULL, '시연용으로 만든 가짜 일정이에요.', 110);
SET @performance_id = LAST_INSERT_ID();
INSERT INTO price_grade (performance_id, name, price) VALUES
  (@performance_id, 'VIP', 110000), (@performance_id, 'R', 88000), (@performance_id, 'S', 55000);
INSERT INTO schedule (performance_id, start_at, booking_open_at)
VALUES (@performance_id, TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 10 DAY), '19:00:00'), TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 5 DAY), '10:00:00'));
SET @schedule_id = LAST_INSERT_ID();
INSERT INTO schedule_seat (schedule_id, seat_id, grade_id, status)
SELECT @schedule_id, t.seat_id,
       (SELECT pg.grade_id FROM price_grade pg
         WHERE pg.performance_id = @performance_id
           AND pg.name = CASE WHEN t.tile <= 3 THEN 'VIP' WHEN t.tile <= 7 THEN 'R' ELSE 'S' END),
       'AVAILABLE'
  FROM (SELECT s.seat_id, NTILE(10) OVER (ORDER BY s.distance_m) AS tile
          FROM seat s WHERE s.venue_id = @venue_id AND s.kind = 'NORMAL') t;
COMMIT;

-- cgv-yongsan-imax
START TRANSACTION;
SET @venue_id = (SELECT venue_id FROM venue WHERE code = 'cgv-yongsan-imax');
INSERT INTO performance (venue_id, title, poster_url, description, running_minutes)
VALUES (@venue_id, 'IMAX 다큐 특별 상영', NULL, '시연용으로 만든 가짜 일정이에요.', 95);
SET @performance_id = LAST_INSERT_ID();
INSERT INTO price_grade (performance_id, name, price) VALUES
  (@performance_id, 'VIP', 110000), (@performance_id, 'R', 88000), (@performance_id, 'S', 55000);
INSERT INTO schedule (performance_id, start_at, booking_open_at)
VALUES (@performance_id, TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 11 DAY), '19:00:00'), TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 5 DAY), '10:00:00'));
SET @schedule_id = LAST_INSERT_ID();
INSERT INTO schedule_seat (schedule_id, seat_id, grade_id, status)
SELECT @schedule_id, t.seat_id,
       (SELECT pg.grade_id FROM price_grade pg
         WHERE pg.performance_id = @performance_id
           AND pg.name = CASE WHEN t.tile <= 3 THEN 'VIP' WHEN t.tile <= 7 THEN 'R' ELSE 'S' END),
       'AVAILABLE'
  FROM (SELECT s.seat_id, NTILE(10) OVER (ORDER BY s.distance_m) AS tile
          FROM seat s WHERE s.venue_id = @venue_id AND s.kind = 'NORMAL') t;
COMMIT;

-- live-arena
START TRANSACTION;
SET @venue_id = (SELECT venue_id FROM venue WHERE code = 'live-arena');
INSERT INTO performance (venue_id, title, poster_url, description, running_minutes)
VALUES (@venue_id, '밴드 연말 콘서트', NULL, '시연용으로 만든 가짜 일정이에요.', 150);
SET @performance_id = LAST_INSERT_ID();
INSERT INTO price_grade (performance_id, name, price) VALUES
  (@performance_id, 'VIP', 110000), (@performance_id, 'R', 88000), (@performance_id, 'S', 55000);
INSERT INTO schedule (performance_id, start_at, booking_open_at)
VALUES (@performance_id, TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 12 DAY), '19:00:00'), TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 5 DAY), '10:00:00'));
SET @schedule_id = LAST_INSERT_ID();
INSERT INTO schedule_seat (schedule_id, seat_id, grade_id, status)
SELECT @schedule_id, t.seat_id,
       (SELECT pg.grade_id FROM price_grade pg
         WHERE pg.performance_id = @performance_id
           AND pg.name = CASE WHEN t.tile <= 3 THEN 'VIP' WHEN t.tile <= 7 THEN 'R' ELSE 'S' END),
       'AVAILABLE'
  FROM (SELECT s.seat_id, NTILE(10) OVER (ORDER BY s.distance_m) AS tile
          FROM seat s WHERE s.venue_id = @venue_id AND s.kind = 'NORMAL') t;
COMMIT;

-- kspo-dome
START TRANSACTION;
SET @venue_id = (SELECT venue_id FROM venue WHERE code = 'kspo-dome');
INSERT INTO performance (venue_id, title, poster_url, description, running_minutes)
VALUES (@venue_id, '겨울 페스티벌 콘서트', NULL, '시연용으로 만든 가짜 일정이에요.', 180);
SET @performance_id = LAST_INSERT_ID();
INSERT INTO price_grade (performance_id, name, price) VALUES
  (@performance_id, 'VIP', 110000), (@performance_id, 'R', 88000), (@performance_id, 'S', 55000);
INSERT INTO schedule (performance_id, start_at, booking_open_at)
VALUES (@performance_id, TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 13 DAY), '19:00:00'), TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 5 DAY), '10:00:00'));
SET @schedule_id = LAST_INSERT_ID();
INSERT INTO schedule_seat (schedule_id, seat_id, grade_id, status)
SELECT @schedule_id, t.seat_id,
       (SELECT pg.grade_id FROM price_grade pg
         WHERE pg.performance_id = @performance_id
           AND pg.name = CASE WHEN t.tile <= 3 THEN 'VIP' WHEN t.tile <= 7 THEN 'R' ELSE 'S' END),
       'AVAILABLE'
  FROM (SELECT s.seat_id, NTILE(10) OVER (ORDER BY s.distance_m) AS tile
          FROM seat s WHERE s.venue_id = @venue_id AND s.kind = 'NORMAL') t;
COMMIT;

-- nc-park
START TRANSACTION;
SET @venue_id = (SELECT venue_id FROM venue WHERE code = 'nc-park');
INSERT INTO performance (venue_id, title, poster_url, description, running_minutes)
VALUES (@venue_id, '프로야구 시연 경기 (창원)', NULL, '시연용으로 만든 가짜 일정이에요.', 190);
SET @performance_id = LAST_INSERT_ID();
INSERT INTO price_grade (performance_id, name, price) VALUES
  (@performance_id, 'VIP', 110000), (@performance_id, 'R', 88000), (@performance_id, 'S', 55000);
INSERT INTO schedule (performance_id, start_at, booking_open_at)
VALUES (@performance_id, TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 14 DAY), '18:00:00'), TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 5 DAY), '10:00:00'));
SET @schedule_id = LAST_INSERT_ID();
INSERT INTO schedule_seat (schedule_id, seat_id, grade_id, status)
SELECT @schedule_id, t.seat_id,
       (SELECT pg.grade_id FROM price_grade pg
         WHERE pg.performance_id = @performance_id
           AND pg.name = CASE WHEN t.tile <= 3 THEN 'VIP' WHEN t.tile <= 7 THEN 'R' ELSE 'S' END),
       'AVAILABLE'
  FROM (SELECT s.seat_id, NTILE(10) OVER (ORDER BY s.distance_m) AS tile
          FROM seat s WHERE s.venue_id = @venue_id AND s.kind = 'NORMAL') t;
COMMIT;

-- gocheok-skydome
START TRANSACTION;
SET @venue_id = (SELECT venue_id FROM venue WHERE code = 'gocheok-skydome');
INSERT INTO performance (venue_id, title, poster_url, description, running_minutes)
VALUES (@venue_id, '프로야구 시연 경기 (고척)', NULL, '시연용으로 만든 가짜 일정이에요.', 190);
SET @performance_id = LAST_INSERT_ID();
INSERT INTO price_grade (performance_id, name, price) VALUES
  (@performance_id, 'VIP', 110000), (@performance_id, 'R', 88000), (@performance_id, 'S', 55000);
INSERT INTO schedule (performance_id, start_at, booking_open_at)
VALUES (@performance_id, TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 15 DAY), '18:00:00'), TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 5 DAY), '10:00:00'));
SET @schedule_id = LAST_INSERT_ID();
INSERT INTO schedule_seat (schedule_id, seat_id, grade_id, status)
SELECT @schedule_id, t.seat_id,
       (SELECT pg.grade_id FROM price_grade pg
         WHERE pg.performance_id = @performance_id
           AND pg.name = CASE WHEN t.tile <= 3 THEN 'VIP' WHEN t.tile <= 7 THEN 'R' ELSE 'S' END),
       'AVAILABLE'
  FROM (SELECT s.seat_id, NTILE(10) OVER (ORDER BY s.distance_m) AS tile
          FROM seat s WHERE s.venue_id = @venue_id AND s.kind = 'NORMAL') t;
COMMIT;

-- daegu-im-bank-park
START TRANSACTION;
SET @venue_id = (SELECT venue_id FROM venue WHERE code = 'daegu-im-bank-park');
INSERT INTO performance (venue_id, title, poster_url, description, running_minutes)
VALUES (@venue_id, '프로축구 시연 경기 (대구)', NULL, '시연용으로 만든 가짜 일정이에요.', 110);
SET @performance_id = LAST_INSERT_ID();
INSERT INTO price_grade (performance_id, name, price) VALUES
  (@performance_id, 'VIP', 110000), (@performance_id, 'R', 88000), (@performance_id, 'S', 55000);
INSERT INTO schedule (performance_id, start_at, booking_open_at)
VALUES (@performance_id, TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 16 DAY), '18:00:00'), TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 5 DAY), '10:00:00'));
SET @schedule_id = LAST_INSERT_ID();
INSERT INTO schedule_seat (schedule_id, seat_id, grade_id, status)
SELECT @schedule_id, t.seat_id,
       (SELECT pg.grade_id FROM price_grade pg
         WHERE pg.performance_id = @performance_id
           AND pg.name = CASE WHEN t.tile <= 3 THEN 'VIP' WHEN t.tile <= 7 THEN 'R' ELSE 'S' END),
       'AVAILABLE'
  FROM (SELECT s.seat_id, NTILE(10) OVER (ORDER BY s.distance_m) AS tile
          FROM seat s WHERE s.venue_id = @venue_id AND s.kind = 'NORMAL') t;
COMMIT;

-- daejeon-wc
START TRANSACTION;
SET @venue_id = (SELECT venue_id FROM venue WHERE code = 'daejeon-wc');
INSERT INTO performance (venue_id, title, poster_url, description, running_minutes)
VALUES (@venue_id, '프로축구 시연 경기 (대전)', NULL, '시연용으로 만든 가짜 일정이에요.', 110);
SET @performance_id = LAST_INSERT_ID();
INSERT INTO price_grade (performance_id, name, price) VALUES
  (@performance_id, 'VIP', 110000), (@performance_id, 'R', 88000), (@performance_id, 'S', 55000);
INSERT INTO schedule (performance_id, start_at, booking_open_at)
VALUES (@performance_id, TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 17 DAY), '18:00:00'), TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL 5 DAY), '10:00:00'));
SET @schedule_id = LAST_INSERT_ID();
INSERT INTO schedule_seat (schedule_id, seat_id, grade_id, status)
SELECT @schedule_id, t.seat_id,
       (SELECT pg.grade_id FROM price_grade pg
         WHERE pg.performance_id = @performance_id
           AND pg.name = CASE WHEN t.tile <= 3 THEN 'VIP' WHEN t.tile <= 7 THEN 'R' ELSE 'S' END),
       'AVAILABLE'
  FROM (SELECT s.seat_id, NTILE(10) OVER (ORDER BY s.distance_m) AS tile
          FROM seat s WHERE s.venue_id = @venue_id AND s.kind = 'NORMAL') t;
COMMIT;
