// 화면에 보이는 글자 만들기: 금액, 회차 시각, 좌석 이름, 시야 지표.

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const pad2 = (n) => String(n).padStart(2, '0');

/** 지표의 기준 키. 백엔드 비교 API가 키를 받지 않아 고정값이다. */
export const BASE_HEIGHT_CM = 170;

export function formatWon(value) {
  return `${Number(value ?? 0).toLocaleString('ko-KR')}원`;
}

/** 백엔드의 LocalDateTime("2026-12-19T14:00:00")은 시간대가 없으므로 그대로 현지 시각으로 읽는다. */
export function toDate(value) {
  return value instanceof Date ? value : new Date(value);
}

function timeLabel(date) {
  const h = date.getHours();
  const m = date.getMinutes();
  const period = h < 12 ? '오전' : '오후';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${period} ${hour12}시${m ? ` ${m}분` : ''}`;
}

export function formatScheduleDate(value) {
  const d = toDate(value);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAYS[d.getDay()]})`;
}

export function formatScheduleTime(value) {
  return timeLabel(toDate(value));
}

/** "12월 19일 (토) 오후 2시" */
export function formatSchedule(value) {
  return `${formatScheduleDate(value)} ${formatScheduleTime(value)}`;
}

/** "12/16 10:00 오픈" */
export function formatOpenAt(value) {
  const d = toDate(value);
  return `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())} 오픈`;
}

/** "12월 25일 오전 10시" (예매가 열리는 시각을 문장 안에 쓸 때) */
export function formatOpenMoment(value) {
  const d = toDate(value);
  const h = d.getHours();
  const minutes = d.getMinutes() ? ` ${d.getMinutes()}분` : '';
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시${minutes}`;
}

/** "12월 7일 오픈" */
export function formatOpenDay(value) {
  const d = toDate(value);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 오픈`;
}

/** 좌석 코드 "1F-B-16-22" → { floor: '1F', section: 'B', row: '16', number: 22, wheelchair } */
export function parseSeatCode(code) {
  const [floor = '', section = '', row = '', number = ''] = String(code).split('-');
  return { floor, section, row, number: Number(number), wheelchair: row === 'WH' };
}

/** 층 이름: "1F" → "1층", "FL" → "플로어" */
export function floorName(floor) {
  if (floor === 'FL') return '플로어';
  return String(floor).replace(/F$/, '층');
}

/** 열 이름: "07" → "7", "A" → "A" (영화관·일부 극장은 글자 열이다) */
export function rowName(row) {
  return /^\d+$/.test(String(row)) ? String(Number(row)) : String(row);
}

/** 구역 이름: "1층 B구역", "플로어 A구역" */
export function sectionName(floor, section) {
  return `${floorName(floor)} ${section}구역`;
}

/** "1층 B구역 16열 22번". 화면에는 코드를 보여 주지 않는다. */
export function seatName(code) {
  const s = parseSeatCode(code);
  if (s.wheelchair) return `${sectionName(s.floor, s.section)} 휠체어석 ${s.number}번`;
  return `${sectionName(s.floor, s.section)} ${rowName(s.row)}열 ${s.number}번`;
}

/** "16열 22번" (같은 구역 안에서 짧게) */
export function seatShortName(code) {
  const s = parseSeatCode(code);
  return s.wheelchair ? `휠체어석 ${s.number}번` : `${rowName(s.row)}열 ${s.number}번`;
}

export function gradeLabel(gradeName) {
  return gradeName ? `${gradeName}석` : '';
}

export function formatDistance(m) {
  return m == null ? '-' : `${Number(m).toFixed(1)}m`;
}

/** 고개 돌림: +가 오른쪽 */
export function formatHeadTurn(deg) {
  if (deg == null) return '-';
  const n = Math.round(Math.abs(Number(deg)));
  if (n === 0) return '거의 정면';
  return `${Number(deg) > 0 ? '오른쪽' : '왼쪽'} ${n}°`;
}

/** 시선: +가 올려다봄 */
export function formatPitch(deg) {
  if (deg == null) return '-';
  const n = Math.round(Math.abs(Number(deg)));
  if (n === 0) return '거의 수평';
  return `${Number(deg) > 0 ? '올려다봄' : '내려다봄'} ${n}°`;
}

export function formatVisibility(ratio) {
  return ratio == null ? '-' : `${Math.round(Number(ratio) * 100)}%`;
}

/** 앞사람 머리 위 여유. 백엔드 값은 cm이고, 앞사람이 없으면 null이다. */
export function formatClearance(cm) {
  if (cm == null) return '앞사람 없음';
  const n = Number(cm);
  return `${n < 0 ? '−' : ''}${Math.abs(n).toFixed(1).replace(/\.0$/, '')}cm`;
}

/** 남은 초 → "04:32" */
export function formatClock(seconds) {
  const left = Math.max(0, Math.floor(seconds));
  return `${pad2(Math.floor(left / 60))}:${pad2(left % 60)}`;
}
