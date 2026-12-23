// 사진 역산: 사진 속 기준점(베이스, 피치 라인, 스크린 모서리 등)의 픽셀 위치로 카메라 위치(=관객 눈 위치)와 화각을 푼다.
// 핀홀 카메라(왜곡 없음, 주점은 사진 가운데)를 가정하고 재투영 오차를 Levenberg–Marquardt로 줄인다.
// 사진을 잘라냈다면 주점이 가운데가 아니어서 오차가 커진다. 그럴 때는 잘리지 않은 사진을 쓴다.

import { v3, sub, dot, cross, norm, toRad } from './math.js';

const DEG = 180 / Math.PI;

/** 방위각(az)·고도(el)·기울기(roll)로 카메라 축을 만든다. 렌더러(makeCamera, three.js lookAt)와 같은 규칙 */
export function cameraBasis(azDeg, elDeg, rollDeg = 0) {
  const az = toRad(azDeg), el = toRad(elDeg);
  const f = v3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
  let r = v3(-Math.cos(az), 0, Math.sin(az));
  let u = cross(r, f);
  if (rollDeg) {
    const c = Math.cos(toRad(rollDeg)), s = Math.sin(toRad(rollDeg));
    [r, u] = [v3(r.x * c + u.x * s, r.y * c + u.y * s, r.z * c + u.z * s), v3(u.x * c - r.x * s, u.y * c - r.y * s, u.z * c - r.z * s)];
  }
  return { f, r, u };
}

/** 눈 위치 eye에서 target을 볼 때의 방위각·고도 */
export function aimAngles(eye, target) {
  const d = sub(target, eye);
  return { az: Math.atan2(d.x, d.z) * DEG, el: Math.atan2(d.y, Math.hypot(d.x, d.z)) * DEG };
}

/** 3D 점을 사진 픽셀로. cam = { eye, az, el, roll, F(픽셀 단위 초점거리) }, image = { width, height } */
export function project(cam, image, P) {
  const { f, r, u } = cameraBasis(cam.az, cam.el, cam.roll);
  const d = sub(P, cam.eye);
  const z = dot(d, f);
  if (z <= 0.05) return null;
  return [image.width / 2 + (cam.F * dot(d, r)) / z, image.height / 2 - (cam.F * dot(d, u)) / z];
}

export const hfovToF = (hfovDeg, width) => width / 2 / Math.tan(toRad(hfovDeg) / 2);
export const fToHfov = (F, width) => 2 * Math.atan(width / 2 / F) * DEG;

// 작은 선형계 풀기(가우스 소거, 부분 피벗)
function solveLinear(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    if (Math.abs(M[piv][c]) < 1e-14) return null;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const k = M[r][c] / M[c][c];
      for (let j = c; j <= n; j++) M[r][j] -= k * M[c][j];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

function invert(A) {
  const n = A.length;
  const cols = [];
  for (let i = 0; i < n; i++) {
    const e = new Array(n).fill(0); e[i] = 1;
    const c = solveLinear(A, e);
    if (!c) return null;
    cols.push(c);
  }
  return A.map((_, i) => cols.map((c) => c[i]));
}

const NAMES = ['x', 'y', 'z', 'az', 'el', 'roll', 'F'];
const STEP = [1e-3, 1e-3, 1e-3, 1e-3, 1e-3, 1e-3, 0.05];

/**
 * @param pairs [{ id, P: {x,y,z}, px: [u, v] }] 점 기준, 또는 [{ id, line: { a, b }, px }] 선 위의 아무 점.
 *   점은 식 2개, 선 위의 점은 식 1개. 카메라 7개 값을 다 풀려면 식이 7개 이상 필요하고, 많을수록 좋다
 * @param image { width, height }
 * @param opts {
 *   inits: [{ eye, az?, el?, hfov? }] 시작 추정(보통 사진 설명에 적힌 좌석의 모델 눈 위치),
 *   fix: { hfov?, roll?, y? } 고정할 값(EXIF로 화각을 알면 hfov 고정),
 *   pixelNoise: 기준점을 찍은 오차 가정(px, 기본 2)
 * }
 */
export function solvePose(pairs, image, opts = {}) {
  const eqs = pairs.reduce((n, q) => n + (q.line ? 1 : 2), 0);
  if (eqs < 6) throw new Error('기준점이 모자라요. 점 하나는 식 2개, 선 위의 점 하나는 식 1개이고, 카메라를 다 풀려면 식이 7개 이상 필요해요.');
  const fix = opts.fix || {};
  const anchor = (q) => q.P ?? v3((q.line.a.x + q.line.b.x) / 2, (q.line.a.y + q.line.b.y) / 2, (q.line.a.z + q.line.b.z) / 2);
  const centroid = pairs.reduce((a, q) => { const P = anchor(q); return v3(a.x + P.x / pairs.length, a.y + P.y / pairs.length, a.z + P.z / pairs.length); }, v3());
  const free = NAMES.map((n) => !((n === 'F' && fix.hfov !== undefined) || (n === 'roll' && fix.roll !== undefined) || (n === 'y' && fix.y !== undefined)));
  const toCam = (p) => ({ eye: v3(p[0], p[1], p[2]), az: p[3], el: p[4], roll: p[5], F: p[6] });

  const residuals = (p) => {
    const cam = toCam(p);
    const out = [];
    for (const q of pairs) {
      if (q.line) {
        // 선 위의 점: 투영한 선까지의 수직 거리 하나
        const a = project(cam, image, q.line.a), b = project(cam, image, q.line.b);
        if (!a || !b) { out.push(1e4); continue; }
        const dx = b[0] - a[0], dy = b[1] - a[1];
        const n = Math.hypot(dx, dy) || 1;
        out.push(((q.px[0] - a[0]) * dy - (q.px[1] - a[1]) * dx) / n);
        continue;
      }
      const uv = project(cam, image, q.P);
      if (!uv) { out.push(1e4, 1e4); continue; }
      out.push(uv[0] - q.px[0], uv[1] - q.px[1]);
    }
    return out;
  };
  const cost = (r) => r.reduce((s, x) => s + x * x, 0);

  const run = (p0) => {
    let p = [...p0];
    let r = residuals(p);
    let c = cost(r);
    let lambda = 1e-3;
    for (let it = 0; it < 300; it++) {
      // 수치 야코비안(자유 변수만)
      const idx = free.map((f, i) => (f ? i : -1)).filter((i) => i >= 0);
      const J = r.map(() => new Array(idx.length).fill(0));
      idx.forEach((pi, k) => {
        const h = STEP[pi] * (pi === 6 ? Math.max(1, p[6] / 100) : 1);
        const pp = [...p]; pp[pi] += h;
        const rp = residuals(pp);
        for (let m = 0; m < r.length; m++) J[m][k] = (rp[m] - r[m]) / h;
      });
      const JtJ = idx.map((_, a) => idx.map((__, b) => J.reduce((s, row) => s + row[a] * row[b], 0)));
      const Jtr = idx.map((_, a) => J.reduce((s, row, m) => s + row[a] * r[m], 0));
      let improved = false;
      for (let tries = 0; tries < 12; tries++) {
        const A = JtJ.map((row, a) => row.map((v, b) => (a === b ? v * (1 + lambda) + 1e-9 : v)));
        const delta = solveLinear(A, Jtr.map((x) => -x));
        if (!delta) { lambda *= 10; continue; }
        const pn = [...p];
        idx.forEach((pi, k) => { pn[pi] += delta[k]; });
        if (pn[6] < 10) pn[6] = 10;
        const rn = residuals(pn);
        const cn = cost(rn);
        if (cn < c) {
          const gain = c - cn;
          p = pn; r = rn; c = cn; lambda = Math.max(lambda / 3, 1e-9); improved = true;
          if (gain < 1e-10 * (1 + c)) it = 1e9;
          break;
        }
        lambda *= 4;
      }
      if (!improved) break;
    }
    return { p, r, c, J: null };
  };

  const width = image.width;
  const inits = (opts.inits && opts.inits.length ? opts.inits : [{ eye: v3(centroid.x, centroid.y + 20, centroid.z + 40) }]);
  const hfovs = fix.hfov !== undefined ? [fix.hfov] : [45, 65, 85];
  let best = null;
  for (const init of inits) {
    const aim = aimAngles(init.eye, centroid);
    for (const hfov of init.hfov !== undefined && fix.hfov === undefined ? [init.hfov, ...hfovs] : hfovs) {
      const p0 = [init.eye.x, fix.y ?? init.eye.y, init.eye.z, init.az ?? aim.az, init.el ?? aim.el, fix.roll ?? 0, hfovToF(fix.hfov ?? hfov, width)];
      const res = run(p0);
      if (!best || res.c < best.c) best = res;
    }
  }

  // 불확실성: 공분산 ≈ σ²(JᵀJ)⁻¹, σ = 찍은 오차 가정과 실제 잔차 중 큰 값
  const p = best.p;
  const m = best.r.length;
  const idx = free.map((f, i) => (f ? i : -1)).filter((i) => i >= 0);
  const r0 = best.r;
  const J = r0.map(() => new Array(idx.length).fill(0));
  idx.forEach((pi, k) => {
    const h = STEP[pi] * (pi === 6 ? Math.max(1, p[6] / 100) : 1);
    const pp = [...p]; pp[pi] += h;
    const rp = residuals(pp);
    for (let q = 0; q < m; q++) J[q][k] = (rp[q] - r0[q]) / h;
  });
  const JtJ = idx.map((_, a) => idx.map((__, b) => J.reduce((s, row) => s + row[a] * row[b], 0)));
  const rms = Math.sqrt(best.c / m);
  const dof = m - idx.length;
  const sigma = Math.max(opts.pixelNoise ?? 2, dof > 0 ? Math.sqrt(best.c / dof) : 0);
  const cov = invert(JtJ);
  const std = {};
  idx.forEach((pi, k) => { std[NAMES[pi]] = cov && cov[k][k] > 0 ? sigma * Math.sqrt(cov[k][k]) : Infinity; });

  const cam = toCam(p);
  return {
    eye: cam.eye,
    az: cam.az, el: cam.el, roll: cam.roll, F: cam.F,
    hfov: fToHfov(cam.F, width),
    rmsPx: rms,
    dof,
    eyeStd: { x: std.x ?? 0, y: std.y ?? 0, z: std.z ?? 0 },
    hfovStd: std.F !== undefined && Number.isFinite(std.F) ? Math.abs(fToHfov(cam.F - std.F, width) - fToHfov(cam.F, width)) : 0,
    residuals: (() => {
      let k = 0;
      return pairs.map((q) => (q.line ? { id: q.id, du: best.r[k++], dv: 0, line: true } : { id: q.id, du: best.r[k++], dv: best.r[k++] }));
    })(),
    camera: cam,
  };
}

/**
 * 사진으로 푼 눈 위치를 모델과 비교한다.
 * seat가 있으면 그 좌석의 눈 위치와 차이를 "무대(경기장)에서 멀어지는 방향 / 줄 방향 / 높이"로 나눠 준다.
 */
export function compareWithModel(venue, solved, seatCode) {
  const E = solved.eye;
  // 위아래로 겹친 층이 있으니 평면이 아니라 3차원 거리로 가장 가까운 좌석을 찾는다
  let nearest = null, nd = Infinity;
  for (const s of venue.seats) {
    const d = Math.hypot(s.eye.x - E.x, s.eye.y - E.y, s.eye.z - E.z);
    if (d < nd) { nd = d; nearest = s; }
  }
  const planDistance = Math.hypot(nearest.eye.x - E.x, nearest.eye.z - E.z);
  const out = { nearest: { seatCode: nearest.seatCode, label: nearest.label, distance: nd, planDistance, heightDiff: E.y - nearest.eye.y } };
  const seat = seatCode ? venue.getSeat(seatCode) : null;
  if (seatCode && !seat) out.seatError = `모델에 ${seatCode} 좌석이 없어요.`;
  if (seat) {
    // 좌석이 바라보는 방향(정면)의 반대 = 무대에서 멀어지는 방향
    const fwd = norm(v3(seat.facing?.x ?? (venue.focus.target.x - seat.eye.x), 0, seat.facing?.z ?? (venue.focus.target.z - seat.eye.z)));
    const away = v3(-fwd.x, 0, -fwd.z);
    const along = v3(-away.z, 0, away.x);
    const d = sub(E, seat.eye);
    out.seat = {
      seatCode, label: seat.label, modelEye: seat.eye,
      away: dot(d, away), along: dot(d, along), up: d.y,
    };
  }
  return out;
}

/**
 * photo-checks/<장소>.json의 기록 하나를 푼다.
 * check = { image, points: { 기준점: [u, v] }, lines: { 기준선: [[u, v], ...] }, seat?, fix?, pixelNoise? }
 */
export function solvePhotoCheck(venue, check) {
  const pairs = Object.entries(check.points || {}).map(([id, px]) => {
    const L = venue.focus.landmarks?.[id];
    if (!L) throw new Error(`${check.id}: '${id}' 기준점이 이 장소에 없어요. 쓸 수 있는 이름: ${Object.keys(venue.focus.landmarks || {}).join(', ')}`);
    return { id, P: L.p, px };
  });
  for (const [id, pts] of Object.entries(check.lines || {})) {
    const L = venue.focus.landmarkLines?.[id];
    if (!L) throw new Error(`${check.id}: '${id}' 기준선이 이 장소에 없어요. 쓸 수 있는 이름: ${Object.keys(venue.focus.landmarkLines || {}).join(', ')}`);
    for (const px of pts) pairs.push({ id, line: L, px });
  }
  const inits = [];
  const seat = check.seat ? venue.getSeat(check.seat) : null;
  if (seat) inits.push({ eye: seat.eye });
  // 좌석을 모르면(또는 모델과 많이 다르면) 여러 자리에서 시작해 본다
  const step = Math.max(1, Math.floor(venue.seats.length / 40));
  for (let i = 0; i < venue.seats.length; i += step) inits.push({ eye: venue.seats[i].eye });
  const solved = solvePose(pairs, check.image, { inits, fix: check.fix, pixelNoise: check.pixelNoise ?? 3 });
  return { solved, compare: compareWithModel(venue, solved, check.seat) };
}
