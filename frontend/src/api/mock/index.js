// 고정 응답. 실제 API 함수와 이름·인자·응답 모양이 같다.
// - npm run dev:mock 이면 모든 API가 여기로 온다.
// - 백엔드에 아직 없는 예매 API 네 개(api/bookings.js)는 항상 여기로 온다.
import { ApiError, tokenStorage, USE_MOCK, notifyUnauthorized } from '../http';
import { session } from '@/utils/storage';
import { sectionName } from '@/utils/format';
import { MOCK_VENUES, venueByKey, venueStore, loadedStore } from './venues';

const HOLD_SECONDS = 300;
const MAX_HOLD = 4;
const STORE_KEY = 'vvs.mock';
const PRICES = { VIP: 110000, R: 88000, S: 55000 };

const delay = (value, ms = 180) => new Promise((resolve) => setTimeout(() => resolve(value), ms));
const fail = (status, code, message, seatCodes = null) => {
  throw new ApiError({ status, code, message, seatCodes });
};
const iso = (date) => {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`;
};
const daysFromNow = (days, hour) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d;
};

// ---- 저장소 (새로 고침해도 남도록 sessionStorage) ----
function load() {
  try {
    return JSON.parse(session.get(STORE_KEY)) ?? {};
  } catch {
    return {};
  }
}
const db = { members: [], seatStates: {}, reservations: [], nextReservationId: 345, ...load() };
if (!db.members.length) {
  db.members.push({ memberId: 1, email: 'demo@example.com', name: '김시연', password: 'password1' });
}
const save = () => session.set(STORE_KEY, JSON.stringify(db));

// ---- 공연 ----
// 장소 10곳에 공연·경기를 하나씩 붙였다(우리금융아트홀은 셋). 모두 시연용 가짜 일정이다.
const DEMO = '시연용으로 만든 가짜 일정이에요.';
const PERFORMANCES = [
  { performanceId: 1, venue: 'woori-art-hall', title: '뮤지컬 〈여름밤의 왈츠〉', runningMinutes: 150, description: '시연용으로 만든 가짜 공연이에요. 소개 글이 들어갈 자리예요.' },
  { performanceId: 2, venue: 'woori-art-hall', title: '겨울 어쿠스틱 라이브', runningMinutes: 120, description: '시연용으로 만든 가짜 공연이에요.' },
  { performanceId: 3, venue: 'woori-art-hall', title: '연극 〈세 번째 초인종〉', runningMinutes: 100, description: '시연용으로 만든 가짜 공연이에요.' },
  { performanceId: 4, venue: 'arko-main-hall', title: '현대무용 〈숨의 모양〉', runningMinutes: 80, description: DEMO },
  { performanceId: 5, venue: 'seoul-film-center-1', title: '독립영화 특별 상영전', runningMinutes: 110, description: DEMO },
  { performanceId: 6, venue: 'cgv-yongsan-imax', title: 'IMAX 다큐 특별 상영', runningMinutes: 95, description: DEMO },
  { performanceId: 7, venue: 'live-arena', title: '밴드 연말 콘서트', runningMinutes: 150, description: DEMO },
  { performanceId: 8, venue: 'kspo-dome', title: '겨울 페스티벌 콘서트', runningMinutes: 180, description: DEMO },
  { performanceId: 9, venue: 'nc-park', title: '프로야구 시연 경기 (창원)', runningMinutes: 190, description: DEMO },
  { performanceId: 10, venue: 'gocheok-skydome', title: '프로야구 시연 경기 (고척)', runningMinutes: 190, description: DEMO },
  { performanceId: 11, venue: 'daegu-im-bank-park', title: '프로축구 시연 경기 (대구)', runningMinutes: 110, description: DEMO },
  { performanceId: 12, venue: 'daejeon-wc', title: '프로축구 시연 경기 (대전)', runningMinutes: 110, description: DEMO },
];
const SCHEDULES = [
  { scheduleId: 12, performanceId: 1, startAt: daysFromNow(7, 14), bookingOpenAt: daysFromNow(-7, 10) },
  { scheduleId: 13, performanceId: 1, startAt: daysFromNow(7, 19), bookingOpenAt: daysFromNow(-7, 10) },
  { scheduleId: 14, performanceId: 1, startAt: daysFromNow(14, 14), bookingOpenAt: daysFromNow(4, 10) },
  { scheduleId: 21, performanceId: 2, startAt: daysFromNow(20, 19), bookingOpenAt: daysFromNow(5, 10) },
  { scheduleId: 31, performanceId: 3, startAt: daysFromNow(3, 19), bookingOpenAt: daysFromNow(-10, 10), soldOut: true },
  // 나머지 장소: 예매 중인 회차 하나씩
  ...[4, 5, 6, 7, 8, 9, 10, 11, 12].map((performanceId, i) => ({
    scheduleId: performanceId * 10 + 1,
    performanceId,
    startAt: daysFromNow(9 + i, performanceId >= 9 ? 18 : 19),
    bookingOpenAt: daysFromNow(-5, 10),
  })),
];
const performanceOf = (schedule) => PERFORMANCES.find((item) => item.performanceId === schedule.performanceId);
const venueOf = (performance) => venueByKey(performance.venue) ?? MOCK_VENUES[0];
/** 회차가 열리는 장소의 좌석 목록 */
const storeOf = (schedule) => venueStore(venueOf(performanceOf(schedule)));
const findSchedule = (scheduleId) => {
  const schedule = SCHEDULES.find((s) => s.scheduleId === Number(scheduleId));
  if (!schedule) fail(404, 'NOT_FOUND', '해당 회차는 존재하지 않습니다.');
  return schedule;
};

// ---- 좌석 상태 ----
function baseStatus(schedule, seat) {
  if (schedule.soldOut) return 'SOLD';
  if (schedule.scheduleId === 13) return 'AVAILABLE';
  if (schedule.bookingOpenAt > new Date()) return 'AVAILABLE'; // 예매 시작 전에는 모두 빈 자리
  const n = seat.seatId * 7 + schedule.scheduleId * 13;
  if (n % 11 === 0) return 'SOLD';
  if (n % 29 === 0) return 'HELD';
  return 'AVAILABLE';
}
function seatState(schedule, seat) {
  const own = db.seatStates[schedule.scheduleId]?.[seat.seatCode];
  if (own) {
    if (own.status === 'HELD' && new Date(own.heldUntil) < new Date()) return 'AVAILABLE';
    return own.status;
  }
  return baseStatus(schedule, seat);
}
function setSeatState(scheduleId, seatCode, state) {
  db.seatStates[scheduleId] ??= {};
  if (state) db.seatStates[scheduleId][seatCode] = state;
  else delete db.seatStates[scheduleId][seatCode];
}
const countFree = (schedule, store) => store.seats.filter((seat) => seatState(schedule, seat) === 'AVAILABLE').length;
/** 남은 좌석 수. 좌석을 아직 펼치지 않은 큰 장소는 목록 화면에서 어림값을 쓴다 */
function remaining(schedule) {
  if (schedule.soldOut) return 0;
  const venue = venueOf(performanceOf(schedule));
  const store = loadedStore(venue);
  return store ? countFree(schedule, store) : Math.round(venue.seatCount * 0.88);
}
const isOpen = (s) => s.bookingOpenAt <= new Date() && s.startAt > new Date();

export async function fetchPerformances() {
  return delay(
    PERFORMANCES.map((p) => {
      const schedules = SCHEDULES.filter((s) => s.performanceId === p.performanceId);
      const open = schedules.filter(isOpen);
      const remainingSeats = open.reduce((sum, s) => sum + remaining(s), 0);
      const upcoming = schedules.filter((s) => s.bookingOpenAt > new Date()).map((s) => s.bookingOpenAt);
      const nextOpenAt = upcoming.length ? iso(new Date(Math.min(...upcoming))) : null;
      let status = 'CLOSED';
      if (open.length && remainingSeats > 0) status = 'ON_SALE';
      else if (open.length) status = 'SOLD_OUT';
      else if (nextOpenAt) status = 'NOT_OPEN';
      return {
        performanceId: p.performanceId,
        title: p.title,
        posterUrl: null,
        runningMinutes: p.runningMinutes,
        venueName: venueOf(p).name,
        minPrice: PRICES.S,
        openScheduleCount: open.length,
        remainingSeats,
        nextOpenAt,
        status,
      };
    }),
  );
}

export async function fetchPerformance(performanceId) {
  const p = PERFORMANCES.find((item) => item.performanceId === Number(performanceId));
  if (!p) fail(404, 'NOT_FOUND', '요청한 정보 없음');
  const venue = venueOf(p);
  const { venue: _venueKey, ...detail } = p;
  return delay({
    ...detail,
    venueId: venue.venueId,
    posterUrl: null,
    venueName: venue.name,
    totalSeats: loadedStore(venue)?.seats.length ?? venue.seatCount,
    modelUrl: venue.modelUrl,
    evidenceGrade: venue.grade,
  });
}

export async function fetchSchedules(performanceId) {
  const p = PERFORMANCES.find((item) => item.performanceId === Number(performanceId));
  if (p) await venueStore(venueOf(p)); // 남은 좌석 수를 세려면 좌석 목록이 있어야 한다
  return delay(
    SCHEDULES.filter((s) => s.performanceId === Number(performanceId)).map((s) => ({
      scheduleId: s.scheduleId,
      performanceId: s.performanceId,
      startAt: iso(s.startAt),
      bookingOpenAt: iso(s.bookingOpenAt),
      remainingSeats: remaining(s),
    })),
  );
}

export async function fetchGrades(performanceId) {
  return delay(
    Object.entries(PRICES).map(([name, price], i) => ({ gradeId: i + 1, performanceId: Number(performanceId), name, price })),
  );
}

function seatRow(schedule, seat) {
  return {
    seatId: seat.seatId,
    seatCode: seat.seatCode,
    floor: seat.floor,
    section: seat.section,
    rowLabel: seat.rowLabel,
    seatNumber: seat.seatNumber,
    kind: seat.kind,
    scheduleSeatId: schedule.scheduleId * 10000 + seat.seatId,
    gradeName: seat.gradeName,
    status: seatState(schedule, seat),
    price: PRICES[seat.gradeName],
  };
}

export async function fetchSeats(scheduleId) {
  const schedule = findSchedule(scheduleId);
  const store = await storeOf(schedule);
  return delay(store.seats.map((seat) => seatRow(schedule, seat)));
}

function metricRow(schedule, seat, store) {
  return { ...seatRow(schedule, seat), ...store.metricsOf(seat) };
}

export async function fetchSeatComparison(scheduleId, seatIds) {
  const schedule = findSchedule(scheduleId);
  const store = await storeOf(schedule);
  return delay(
    seatIds.map((id) => store.byId.get(Number(id))).filter(Boolean).map((seat) => metricRow(schedule, seat, store)),
  );
}

// ---- 회원 ----
const tokenOf = (member) => `mock-token-${member.memberId}`;
const toMember = ({ memberId, email, name }) => ({ memberId, email, name });

/** 고정 응답에서 로그인한 회원 번호. 전체 고정 응답 모드에서만 토큰을 검사한다. */
function requireMemberId() {
  const token = tokenStorage.get();
  if (!token) {
    notifyUnauthorized();
    fail(401, 'UNAUTHORIZED', '로그인이 필요해요.');
  }
  const match = /^mock-token-(\d+)$/.exec(token);
  return match ? Number(match[1]) : 0;
}

export async function login({ email, password }) {
  await delay();
  const member = db.members.find((m) => !m.withdrawn && m.email === email && m.password === password);
  if (!member) fail(401, 'LOGIN_FAILED', '이메일 또는 비밀번호 불일치');
  return { accessToken: tokenOf(member), member: toMember(member) };
}

export async function signup({ email, name, password }) {
  await delay();
  if (db.members.some((m) => m.email === email)) fail(409, 'DUPLICATE_EMAIL', '이메일 중복');
  const member = { memberId: db.members.length + 1, email, name, password };
  db.members.push(member);
  save();
  return { accessToken: tokenOf(member), member: toMember(member) };
}

function findMe() {
  const memberId = requireMemberId();
  const member = db.members.find((m) => m.memberId === memberId && !m.withdrawn);
  if (!member) {
    notifyUnauthorized();
    fail(401, 'UNAUTHORIZED', '로그인이 필요해요.');
  }
  return member;
}

export async function fetchMe() {
  await delay();
  return toMember(findMe());
}

export async function updateMe({ name, currentPassword, newPassword }) {
  await delay();
  if (name == null && newPassword == null) fail(400, 'INVALID_REQUEST', '수정할 정보를 입력해 주세요');
  const member = findMe();
  if (newPassword != null) {
    if (currentPassword !== member.password) fail(401, 'LOGIN_FAILED', '현재 비밀번호가 일치하지 않아요');
    member.password = newPassword;
  }
  if (name != null) member.name = name.trim();
  save();
  return toMember(member);
}

export async function withdrawMe(password) {
  await delay();
  const member = findMe();
  if (password !== member.password) fail(401, 'LOGIN_FAILED', '현재 비밀번호가 일치하지 않아요');
  const now = new Date();
  const active = db.reservations.some((r) => r.memberId === member.memberId
    && ((r.status === 'PENDING' && new Date(r.expiresAt) >= now) || (r.status === 'CONFIRMED' && new Date(r.startAt) > now)));
  if (active) fail(409, 'ACTIVE_RESERVATION_EXISTS', '진행 중인 예매가 있어요. 예매를 취소한 뒤 탈퇴해 주세요');
  Object.assign(member, { email: `withdrawn-${member.memberId}@deleted.invalid`, name: '탈퇴회원', password: null, withdrawn: true });
  save();
}

// ---- 선점과 예매 ----
export async function holdSeats(scheduleId, seatCodes) {
  await delay();
  const memberId = requireMemberId();
  const schedule = findSchedule(scheduleId);
  const store = await storeOf(schedule);
  const codes = [...new Set(seatCodes)];
  if (new Date() < schedule.bookingOpenAt) fail(409, 'BOOKING_NOT_OPEN', '예매 오픈 전');
  if (new Date() > schedule.startAt) fail(409, 'BOOKING_CLOSED', '예매 종료');
  const missing = codes.filter((code) => !store.byCode.has(code));
  if (missing.length) fail(404, 'NOT_FOUND', '존재하지 않는 좌석입니다', missing);
  const mine = Object.values(db.seatStates[schedule.scheduleId] ?? {}).filter(
    (s) => s.status === 'HELD' && s.memberId === memberId && new Date(s.heldUntil) >= new Date(),
  ).length;
  if (mine + codes.length > MAX_HOLD) fail(409, 'HOLD_LIMIT_EXCEEDED', '선점 가능 좌석 수 초과');
  const taken = codes.filter((code) => seatState(schedule, store.byCode.get(code)) !== 'AVAILABLE');
  if (taken.length) fail(409, 'SEAT_UNAVAILABLE', '이미 선점된 좌석', taken);

  const heldUntil = iso(new Date(Date.now() + HOLD_SECONDS * 1000));
  const reservationId = db.nextReservationId;
  db.nextReservationId += 1;
  codes.forEach((code) => setSeatState(schedule.scheduleId, code, { status: 'HELD', heldUntil, memberId, reservationId }));
  const seats = codes.map((code) => {
    const seat = store.byCode.get(code);
    return {
      seatCode: seat.seatCode,
      floor: seat.floor,
      section: seat.section,
      rowLabel: seat.rowLabel,
      seatNumber: seat.seatNumber,
      gradeName: seat.gradeName,
      price: PRICES[seat.gradeName],
    };
  });
  const totalPrice = seats.reduce((sum, seat) => sum + seat.price, 0);
  const performance = performanceOf(schedule);
  db.reservations.unshift({
    reservationId,
    memberId,
    scheduleId: schedule.scheduleId,
    status: 'PENDING',
    performanceTitle: performance.title,
    venueName: venueOf(performance).name,
    startAt: iso(schedule.startAt),
    expiresAt: heldUntil,
    totalPrice,
    seats,
  });
  save();
  return { reservationId, seatCodes: codes, totalPrice, heldUntil };
}

// 백엔드의 ReservationResponse와 같은 모양. 선점 시간이 지난 PENDING은 EXPIRED로 보인다.
function toReservation(r) {
  const status = r.status === 'PENDING' && new Date(r.expiresAt) < new Date() ? 'EXPIRED' : r.status;
  const { reservationId, performanceTitle, venueName, startAt, expiresAt, totalPrice, seats } = r;
  return { reservationId, status, performanceTitle, venueName, startAt, expiresAt, totalPrice, seats };
}
function findMine(reservationId) {
  const memberId = requireMemberId();
  const reservation = db.reservations.find((r) => r.reservationId === Number(reservationId));
  if (!reservation) fail(404, 'NOT_FOUND', '존재하지 않는 예매정보');
  if (reservation.memberId !== memberId) fail(403, 'FORBIDDEN', '예매한 회원과 정보 일치하지 않음');
  return reservation;
}

export async function fetchReservation(reservationId) {
  await delay();
  return toReservation(findMine(reservationId));
}

export async function confirmPayment(reservationId) {
  await delay();
  const reservation = findMine(reservationId);
  if (reservation.status !== 'PENDING') fail(409, 'ALREADY_PROCESSED', '이미 처리된 예매');
  if (new Date(reservation.expiresAt) < new Date()) fail(409, 'HOLD_EXPIRED', '선점 시간 만료');
  reservation.status = 'CONFIRMED';
  reservation.seats.forEach((s) => setSeatState(reservation.scheduleId, s.seatCode, { status: 'SOLD', reservationId: reservation.reservationId }));
  save();
  return toReservation(reservation);
}

// 토스 결제 흉내: 주문 번호를 기억해 두었다가 승인 때 예매를 찾는다
const mockOrders = new Map();
export async function readyPayment(reservationId) {
  await delay();
  const reservation = findMine(reservationId);
  if (reservation.status !== 'PENDING') fail(409, 'ALREADY_PROCESSED', '이미 처리된 예매');
  if (new Date(reservation.expiresAt) < new Date()) fail(409, 'HOLD_EXPIRED', '선점 시간 만료');
  const orderId = `VVS-${reservation.reservationId}-${Math.random().toString(36).slice(2, 12).padEnd(10, '0')}`;
  mockOrders.set(orderId, reservation.reservationId);
  session.set('vvs.mock.orders', JSON.stringify([...mockOrders]));
  return { orderId, amount: reservation.totalPrice };
}

export async function confirmTossPayment({ orderId, amount }) {
  if (!mockOrders.size) JSON.parse(session.get('vvs.mock.orders') ?? '[]').forEach(([k, v]) => mockOrders.set(k, v));
  const reservationId = mockOrders.get(orderId);
  if (!reservationId) fail(404, 'NOT_FOUND', '존재하지 않는 주문');
  if (findMine(reservationId).totalPrice !== Number(amount)) fail(400, 'PAYMENT_AMOUNT_MISMATCH', '결제 금액 불일치');
  return confirmPayment(reservationId);
}

export async function fetchMyReservations() {
  await delay();
  const memberId = requireMemberId();
  return db.reservations.filter((r) => r.memberId === memberId).map(toReservation);
}

export async function cancelReservation(reservationId) {
  await delay();
  const reservation = findMine(reservationId);
  if (reservation.status === 'CANCELLED') return;
  const expired = reservation.status === 'PENDING' && new Date(reservation.expiresAt) < new Date();
  if (!expired) reservation.seats.forEach((s) => setSeatState(reservation.scheduleId, s.seatCode, null));
  reservation.status = 'CANCELLED';
  save();
}

// ---- AI 좌석 추천 ----
export async function requestRecommendation({ scheduleId, message }) {
  await delay(null, 600);
  const budget = /(\d+)\s*만\s*원?/.exec(message);
  const count = /(\d)\s*(명|석|자리)/.exec(message);
  const understood = {
    budgetMax: budget ? Number(budget[1]) * 10000 : null,
    count: count ? Math.min(4, Math.max(1, Number(count[1]))) : 1,
    priority: /가까/.test(message) ? 'CLOSE' : /정면|가운데/.test(message) ? 'CENTER' : 'BALANCED',
  };
  if (!scheduleId) {
    return {
      reply: '먼저 공연과 회차를 골라 주세요. 그 회차의 빈 좌석 중에서 추천해 드릴게요.',
      understood,
      recommendations: [],
      fallback: false,
    };
  }
  const schedule = findSchedule(scheduleId);
  const store = await storeOf(schedule);
  const score = (s) =>
    understood.priority === 'CLOSE' ? s.distanceM : Math.abs(s.headTurnDeg) * 0.6 + s.distanceM * 0.4;
  const picked = [];
  const usedRows = new Set();
  const candidates = store.seats.filter(
    (s) =>
      s.kind === 'NORMAL' &&
      seatState(schedule, s) === 'AVAILABLE' &&
      (!understood.budgetMax || PRICES[s.gradeName] <= understood.budgetMax),
  ).sort((a, b) => score(a) - score(b));
  for (const seat of candidates) {
    if (picked.length === 3) break;
    const rowKey = `${seat.floor}-${seat.section}-${seat.rowLabel}`;
    if (usedRows.has(rowKey)) continue;
    const group = [seat];
    for (let i = 1; i < understood.count; i += 1) {
      const next = store.byCode.get(seat.seatCode.replace(/\d+$/, (m) => String(seat.seatNumber + i).padStart(m.length, '0')));
      if (next && seatState(schedule, next) === 'AVAILABLE') group.push(next);
    }
    if (group.length !== understood.count) continue;
    usedRows.add(rowKey);
    picked.push(group);
  }
  const recommendations = picked.map((group, i) => {
    const first = group[0];
    const last = group[group.length - 1];
    const numbers = group.length === 1 ? `${first.seatNumber}번` : `${first.seatNumber}~${last.seatNumber}번`;
    return {
      rank: i + 1,
      label: `${sectionName(first.floor, first.section)} ${first.rowLabel}열 ${numbers}`,
      seatIds: group.map((s) => s.seatId),
      totalPrice: group.reduce((sum, s) => sum + PRICES[s.gradeName], 0),
      reason: understood.priority === 'CLOSE' ? '무대와 가까워서 배우 표정이 잘 보여요.' : '정면에 가깝고 가림이 적어요.',
      seats: group.map((s) => metricRow(schedule, s, store)),
    };
  });
  return {
    reply: recommendations.length
      ? '지금 남은 자리에서 조건에 맞는 자리를 찾았어요.'
      : '조건에 맞는 빈 자리를 찾지 못했어요. 조건을 바꿔서 다시 물어봐 주세요.',
    understood,
    recommendations,
    fallback: false,
  };
}
