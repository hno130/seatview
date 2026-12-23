// 좌석 한 자리의 시야 지표와 두 자리 비교 문장.
// 이 숫자들이 비교 화면의 "근거"이자, 나중에 AI 추천이 쓸 입력이다.

import {
  sub, len, flat, dot, norm, flatNorm, toDeg, clamp, round, signedYawDeg,
  segmentHitsBox, pointInBox,
} from './math.js';

/**
 * 앞사람 머리 위로 시선이 얼마나 지나가는지(C값, mm)의 참고 기준.
 * 경기장 관람석 설계 지침에서 흔히 인용되는 값이다. 출처를 확인한 뒤 발표 자료에 쓰고,
 * 합격·불합격 판정이 아니라 비교용 참고값으로만 보여줄 것.
 */
export const C_VALUE_REFERENCE_MM = { min: 60, good: 90, excellent: 120 };

const AREA_NOUN = { proscenium: '무대', screen: '스크린', pitch: '피치', diamond: '그라운드' };
export const areaNoun = (venue) =>
  AREA_NOUN[venue.focus.type] ?? (venue.focus.reference.label === '출연자' ? '무대' : '코트');

function angleBetweenDeg(eye, a, b) {
  const u = norm(sub(a, eye));
  const w = norm(sub(b, eye));
  return toDeg(Math.acos(clamp(dot(u, w), -1, 1)));
}

/** 점들이 시야에서 차지하는 가로 각도(도) */
export function horizontalSpanDeg(eye, points) {
  let cx = 0, cz = 0;
  for (const p of points) { cx += p.x; cz += p.z; }
  const center = { x: cx / points.length, y: eye.y, z: cz / points.length };
  const ref = sub(center, eye);
  const bearings = points.map((p) => signedYawDeg(ref, sub(p, eye)));
  return Math.max(...bearings) - Math.min(...bearings);
}

/**
 * 대상 위 샘플 점들이 눈에서 보이는지 검사한다.
 *
 * 점은 부분(part)별로 나뉜다.
 *   figure  출연자·선수 머리 높이 → 사람들이 가장 신경 쓰는 것. overall과 left/center/right는 이것으로 계산
 *   screen  영화관 스크린 면(영화관은 이것이 주 대상)
 *   floor   무대·경기면 바닥(눈높이가 무대보다 낮으면 안 보이는 게 정상)
 *   upper   무대 윗부분(위층 바닥 아래 뒷자리에서 잘리는지)
 * left / center / right 는 그 자리에 앉은 사람 기준의 왼쪽·가운데·오른쪽 1/3.
 */
export function visibility(venue, eye) {
  const near = venue.occluders.filter((o) => !pointInBox(eye, o));
  // 손잡이 봉처럼 가는 물체(thin)는 가림 비율에 넣지 않고 '시야를 가로지르는 선'으로 따로 센다
  const occ = near.filter((o) => !o.thin);
  const thin = near.filter((o) => o.thin);
  const toTarget = sub(venue.focus.target, eye);
  const crossCount = {};
  const results = venue.focus.samples.map((s) => {
    const hit = occ.find((o) => segmentHitsBox(eye, s.p, o));
    for (const o of thin) if (segmentHitsBox(eye, s.p, o)) crossCount[o.source] = (crossCount[o.source] || 0) + 1;
    return { part: s.part, visible: !hit, by: hit ? hit.source || '장애물' : null, bearing: signedYawDeg(toTarget, sub(s.p, eye)) };
  });
  const crossing = Object.entries(crossCount).map(([source, n]) => ({ source, share: n / results.length }));
  const share = (arr) => (arr.length ? arr.filter((r) => r.visible).length / arr.length : 1);
  const topBlockers = (arr) => {
    const count = {};
    for (const r of arr) if (r.by) count[r.by] = (count[r.by] || 0) + 1;
    return Object.entries(count)
      .sort((a, b) => b[1] - a[1])
      .map(([source, n]) => ({ source, share: n / arr.length }));
  };
  let main = results.filter((r) => r.part === 'figure' || r.part === 'screen');
  if (!main.length) main = results;
  const sorted = main.slice().sort((a, b) => a.bearing - b.bearing);
  const third = Math.ceil(sorted.length / 3);
  const sides = { left: sorted.slice(0, third), center: sorted.slice(third, third * 2), right: sorted.slice(third * 2) };
  const parts = {};
  for (const r of results) (parts[r.part] ||= []).push(r);
  return {
    overall: share(main),
    left: share(sides.left),
    center: share(sides.center),
    right: share(sides.right),
    sideBlockers: Object.fromEntries(Object.entries(sides).map(([k, v]) => [k, topBlockers(v)[0]?.source ?? null])),
    parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, share(v)])),
    partBlockers: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, topBlockers(v)[0]?.source ?? null])),
    blockers: topBlockers(results),
    crossing,
  };
}

/**
 * C값(mm): 내 시선이 앞줄 사람 눈높이보다 얼마나 위로 지나가는지.
 * C = R·(D_front / D) − R_front
 *   R, D       : 내 눈과 '가장 가까운 대상 가장자리' 사이의 높이차, 수평거리
 *   R_front    : 앞줄 사람 눈과 그 가장자리의 높이차
 *   D_front    : 앞줄 사람까지 시선 방향으로 잰 수평거리
 * 첫 열은 앞사람이 없으므로 null.
 */
export function cValueMm(venue, seat) {
  if (seat.prevRowEyeY == null) return null;
  const P = venue.focus.sightlineEdge(seat.eye);
  const toP = flat(sub(P, seat.eye));
  const D = len(toP);
  if (D < 0.5) return null;
  const cosPhi = Math.max(0.25, dot(flatNorm(seat.facing), norm(toP)));
  const Df = D - seat.rowDepth / cosPhi;
  if (Df <= 0.2) return null;
  const R = seat.eye.y - P.y;
  const Rf = seat.prevRowEyeY - P.y;
  return (R * (Df / D) - Rf) * 1000;
}

/**
 * 앞사람 머리 위 여유 계산의 가정값.
 * - 앉은 눈높이는 키의 약 45%라서 키 1cm당 눈이 4.5mm 오르내린다. 키 170cm일 때 눈높이가 설정의 eyeHeight다.
 * - 머리 꼭대기는 눈보다 0.12m 위(관객 모습과 같은 기준). 머리 중심은 눈보다 0.08m 뒤.
 * - 앞사람: 같은 층에서, 내 시선 양옆 0.3m 안에 머리가 있는 관객 중 나와 가장 가까운 사람(보통 바로 앞 열).
 *   엇갈린 배치라 바로 앞 열에 시선이 지나는 사람이 없으면 그 앞 열 사람이 앞사람이 된다.
 * - 시선의 끝은 C값과 같은 '가장 가까운 대상 가장자리'(공연장은 무대 앞 끝)다.
 */
export const CLEARANCE = { referenceHeightCm: 170, eyePerCm: 0.0045, headTopAboveEye: 0.12, headBehindEye: 0.08, corridor: 0.3 };

/** 키에 따른 앉은 눈높이 변화(m). 170cm면 0 */
export const eyeShiftForHeight = (heightCm) => CLEARANCE.eyePerCm * ((heightCm ?? CLEARANCE.referenceHeightCm) - CLEARANCE.referenceHeightCm);

const headGrids = new WeakMap();
function headGrid(venue) {
  let g = headGrids.get(venue);
  if (g) return g;
  const cell = 1;
  const cells = new Map();
  for (const s of venue.seats) {
    if (s.kind === 'wheelchair') continue;
    const hx = s.position.x - s.facing.x * CLEARANCE.headBehindEye;
    const hz = s.position.z - s.facing.z * CLEARANCE.headBehindEye;
    const k = `${Math.floor(hx / cell)},${Math.floor(hz / cell)}`;
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push({ seat: s, x: hx, z: hz, top: s.eye.y + CLEARANCE.headTopAboveEye });
  }
  g = { cell, cells };
  headGrids.set(venue, g);
  return g;
}

/**
 * 앞사람 머리 위 여유(cm, 소수 첫째 자리): 내 눈에서 '가장 가까운 대상 가장자리'(무대 앞 끝 등)로 가는 시선이
 * 앞사람 머리 꼭대기보다 얼마나 위로 지나가는지. 음수면 앞사람 머리에 그 가장자리가 가린다.
 * C값(시선이 앞사람 '눈'보다 얼마나 위로 지나가는지, mm)과의 관계: 여유(cm) = (C값 − 120mm) / 10(키 170cm 기준).
 * @param options { heightCm: 내 키(기본 170), frontHeightCm: 앞사람 키(기본 170) }
 * @returns { cm, bySeatCode, heightCm } 또는 앞사람이 없으면 null(첫 열, 2층 첫 열처럼 앞이 난간인 자리)
 */
export function clearance(venue, seatOrCode, { heightCm = CLEARANCE.referenceHeightCm, frontHeightCm = CLEARANCE.referenceHeightCm } = {}) {
  const seat = resolveSeat(venue, seatOrCode);
  const eyeY = seat.eye.y + eyeShiftForHeight(heightCm);
  const frontShift = eyeShiftForHeight(frontHeightCm);
  const P = venue.focus.sightlineEdge(seat.eye);
  const dx = P.x - seat.eye.x, dz = P.z - seat.eye.z;
  const D = Math.hypot(dx, dz);
  if (D < 0.5) return null;
  const ux = dx / D, uz = dz / D;
  const { cell, cells } = headGrid(venue);
  const seen = new Set();
  let best = null;
  const steps = Math.ceil(D / (cell * 0.5));
  for (let i = 0; i <= steps; i++) {
    const cx = seat.eye.x + ux * (i * cell * 0.5), cz = seat.eye.z + uz * (i * cell * 0.5);
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      const k = `${Math.floor(cx / cell) + ox},${Math.floor(cz / cell) + oz}`;
      if (seen.has(k)) continue;
      seen.add(k);
      for (const h of cells.get(k) || []) {
        if (h.seat === seat || h.seat.floor !== seat.floor) continue;
        const rx = h.x - seat.eye.x, rz = h.z - seat.eye.z;
        const t = rx * ux + rz * uz;
        if (t <= 0.2 || t >= D - 0.05) continue;
        if (Math.abs(rx * uz - rz * ux) > CLEARANCE.corridor) continue;
        if (best && t >= best.t) continue; // 가장 가까운 앞사람만 본다
        const lineY = eyeY + (P.y - eyeY) * (t / D);
        best = { t, c: lineY - (h.top + frontShift), seat: h.seat };
      }
    }
  }
  // 0.1cm 단위로 반올림(-0은 0으로)
  return best ? { cm: Math.round(best.c * 1000) / 10 || 0, bySeatCode: best.seat.seatCode, heightCm } : null;
}

const resolveSeat = (venue, s) => {
  const seat = typeof s === 'string' ? venue.seatIndex.get(s) : s;
  if (!seat) throw new Error(`좌석 '${s}'을 찾을 수 없어요.`);
  return seat;
};

export function seatMetrics(venue, seatOrCode, { heightCm } = {}) {
  const seat = resolveSeat(venue, seatOrCode);
  const cl = clearance(venue, seat, { heightCm });
  const T = venue.focus.target;
  const d = sub(T, seat.eye);
  const ref = venue.focus.reference;
  const vis = visibility(venue, seat.eye);
  const c = cValueMm(venue, seat);
  const r1 = (x) => round(x, 1);
  return {
    seatCode: seat.seatCode,
    label: seat.label,
    lookLabel: venue.focus.lookLabel,
    distance: r1(len(d)),
    headTurnDeg: r1(signedYawDeg(seat.facing, d)),
    pitchDeg: r1(toDeg(Math.atan2(d.y, len(flat(d))))),
    refLabel: ref.label,
    refAngularDeg: round(angleBetweenDeg(seat.eye, ref.bottom, ref.top), 2),
    coverageDeg: r1(horizontalSpanDeg(seat.eye, venue.focus.coveragePoints)),
    visibility: {
      overall: round(vis.overall, 3),
      left: round(vis.left, 3),
      center: round(vis.center, 3),
      right: round(vis.right, 3),
      sideBlockers: vis.sideBlockers,
      parts: Object.fromEntries(Object.entries(vis.parts).map(([k, v]) => [k, round(v, 3)])),
      partBlockers: vis.partBlockers,
      blockers: vis.blockers.map((b) => ({ source: b.source, share: round(b.share, 3) })),
      crossing: vis.crossing.map((b) => ({ source: b.source, share: round(b.share, 3) })),
    },
    cValueMm: c == null ? null : Math.round(c),
    clearanceCm: cl ? cl.cm : null, // 앞사람 머리 위 여유(cm). 키 heightCm(기본 170) 기준
    clearanceBy: cl ? cl.bySeatCode : null,
    heightCm: heightCm ?? CLEARANCE.referenceHeightCm,
    source: seat.source ?? 'model',
  };
}

const pct = (x) => Math.round(x * 100);
const SIDE_NAME = { left: '왼편', center: '가운데', right: '오른편' };
export const josa = (word, withBatchim, without) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return word + without;
  return word + (code % 28 ? withBatchim : without);
};

/** 두 자리를 비교하고, 숫자에서 바로 나온 문장만 만든다(추측 문장 없음) */
export function compareSeats(venue, seatA, seatB, { heightCm } = {}) {
  const A = seatMetrics(venue, seatA, { heightCm });
  const B = seatMetrics(venue, seatB, { heightCm });
  const noun = areaNoun(venue);
  const sentences = [];
  const both = [['A', A], ['B', B]];

  // 1. 크기
  const ratio = B.refAngularDeg / A.refAngularDeg;
  if (venue.focus.type === 'screen') {
    sentences.push(`스크린이 시야에서 차지하는 가로 각도는 A ${A.coverageDeg}°, B ${B.coverageDeg}°예요.`);
  } else if (Math.abs(1 - ratio) >= 0.05) {
    const [small, big, r] = ratio < 1 ? ['B', 'A', ratio] : ['A', 'B', 1 / ratio];
    sentences.push(`${small} 자리에서 ${josa(A.refLabel, '은', '는')} ${big} 자리의 약 ${pct(r)}% 크기로 보여요.`);
  } else {
    sentences.push(`두 자리에서 ${josa(A.refLabel, '이', '가')} 보이는 크기는 거의 같아요.`);
  }
  // 2. 거리
  sentences.push(`${A.lookLabel}까지 A ${A.distance}m, B ${B.distance}m예요.`);
  // 3. 고개·시선 각도
  for (const [k, m] of both) {
    if (Math.abs(m.headTurnDeg) >= 15) {
      sentences.push(`${k} 자리는 고개를 ${m.headTurnDeg > 0 ? '오른쪽' : '왼쪽'}으로 약 ${Math.round(Math.abs(m.headTurnDeg))}° 돌려야 해요.`);
    }
    if (m.pitchDeg <= -15) sentences.push(`${k} 자리는 약 ${Math.round(-m.pitchDeg)}° 내려다봐요.`);
    if (m.pitchDeg >= 10) sentences.push(`${k} 자리는 약 ${Math.round(m.pitchDeg)}° 올려다봐요.`);
  }
  // 4. 가려짐(왼편·오른편은 그 자리에 앉은 사람이 보는 방향 기준)
  const isScreen = venue.focus.type === 'screen';
  const who = josa(A.refLabel, '이', '가');
  for (const [k, m] of both) {
    const v = m.visibility;
    for (const side of ['left', 'center', 'right']) {
      const hidden = 1 - v[side];
      if (hidden < 0.1) continue;
      const by = v.sideBlockers?.[side];
      const cause = by ? ` 원인: ${by}.` : '';
      const where = `${noun} ${SIDE_NAME[side]}`;
      if (isScreen) sentences.push(`${k} 자리에서는 ${where}의 약 ${pct(hidden)}%가 가려져요.${cause}`);
      else if (hidden >= 0.7) sentences.push(`${k} 자리에서는 ${where}에 선 ${who} 거의 보이지 않아요.${cause}`);
      else sentences.push(`${k} 자리에서는 ${where}에 선 ${who} 위치에 따라 가려져요(검사한 위치의 약 ${pct(hidden)}%).${cause}`);
    }
    const floor = v.parts.floor;
    if (floor !== undefined && floor < 0.5 && (venue.focus.type === 'proscenium' || noun === '무대')) {
      const by = v.partBlockers.floor || '';
      if (by.startsWith('무대')) {
        sentences.push(`${k} 자리는 눈높이가 무대 바닥과 비슷하거나 낮아서 무대 바닥 대부분이 안 보여요(발밑 동작이 잘려요).`);
      } else {
        sentences.push(`${k} 자리에서는 무대 바닥의 약 ${pct(1 - floor)}%가 가려져요(발밑 동작이 잘려요). 원인: ${by}.`);
      }
    }
    for (const c of v.crossing || []) {
      if (c.share >= 0.1) sentences.push(`${k} 자리에서는 ${c.source}가 무대를 가로지르는 가는 선으로 보여요(검사한 위치의 약 ${pct(c.share)}%와 겹침).`);
    }
    const upper = v.parts.upper;
    if (upper !== undefined && upper < 0.8) {
      sentences.push(`${k} 자리에서는 무대 윗부분의 약 ${pct(1 - upper)}%가 가려져요. 원인: ${v.partBlockers.upper}.`);
    }
  }
  // 5. 앞사람 머리 위 여유(키 반영)
  for (const [k, m] of both) {
    const cm = m.clearanceCm;
    if (cm == null) continue;
    const who = `키 ${m.heightCm}cm 기준`;
    // 여유 0cm는 C값 120mm(머리 꼭대기 = 눈 + 0.12m)와 같다. -6cm까지는 맨 앞 끝만 살짝 걸리는 정도
    const limit = C_VALUE_REFERENCE_MM.min / 10;
    if (cm < -limit) sentences.push(`${k} 자리는 앞사람 머리가 ${noun} 앞쪽을 가려요(머리 위 여유 ${cm}cm, ${who}). 앞사람 머리 사이로 보게 돼요.`);
    else if (cm < 0) sentences.push(`${k} 자리는 앞사람 머리 꼭대기에 ${noun} 맨 앞 끝이 살짝 걸려요(머리 위 여유 ${cm}cm, ${who}).`);
    else if (cm < limit) sentences.push(`${k} 자리는 앞사람 머리 위로 ${noun} 맨 앞 끝까지 보이지만 여유가 ${cm}cm로 빠듯해요(${who}).`);
  }
  return { a: A, b: B, sizeRatio: round(ratio, 3), sentences };
}
