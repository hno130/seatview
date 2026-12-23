// 좌석 블록 하나를 실제 좌석 목록과 계단(단) 형상으로 펼친다.
//
// 블록 = "첫 열 기준선을 따라 좌석이 놓이고, 뒤로 갈수록 한 단씩 높아지는 묶음".
// 공연장·영화관·야구장·축구장·체육관이 모두 이 블록의 반복으로 표현된다.

import {
  v3, add, sub, scale, dot, len, flat, flatNorm, fromXZ, rightOf,
  rotYForAxis, toRad, dist,
} from './math.js';

const box = (center, size, rotY, material, extra = {}) => ({
  kind: 'box', center, size, rotY, material, layer: 10, ...extra, // 입체(간이 렌더러가 바닥 면으로만 그리지 않도록)
});

/** 열 사이 단 높이 배열(길이 count-1)을 만든다 */
function riseList(rows, depth) {
  const n = rows.count - 1;
  if (Array.isArray(rows.rises)) return rows.rises.slice();
  if (rows.rakeDeg !== undefined) return Array(n).fill(depth * Math.tan(toRad(rows.rakeDeg)));
  return Array(n).fill(rows.rise ?? 0);
}

/** 0 → A, 25 → Z, 26 → AA ... (엑셀 열 이름 방식) */
function toLetters(n) {
  let s = '';
  let k = n + 1;
  while (k > 0) {
    const m = (k - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    k = Math.floor((k - 1) / 26);
  }
  return s;
}

export function rowLabels(rows) {
  const count = rows.count;
  if (Array.isArray(rows.labels)) return rows.labels.slice(0, count).map(String);
  if (rows.labels === 'letter') {
    const skip = new Set((rows.skipLetters || []).map((c) => c.toUpperCase()));
    const seq = [];
    for (let i = 0; seq.length < count + 400 && i < 2000; i++) {
      const l = toLetters(i);
      if (![...l].some((c) => skip.has(c))) seq.push(l);
    }
    const startIdx = Math.max(0, seq.indexOf(String(rows.start || 'A').toUpperCase()));
    return seq.slice(startIdx, startIdx + count);
  }
  const start = Number.isInteger(rows.start) ? rows.start : 1;
  return Array.from({ length: count }, (_, i) => String(start + i));
}

function seatsInRow(perRow, i, fillLength, width) {
  if (perRow === 'fill') return Math.max(1, Math.floor(fillLength / width + 1e-6));
  if (Number.isInteger(perRow)) return perRow;
  if (Array.isArray(perRow)) return perRow[i];
  return Math.max(1, Math.round(perRow.start + (perRow.delta ?? 0) * i));
}

const pad = (s, width) => (/^\d+$/.test(s) ? s.padStart(width, '0') : s);

export function seatCode(floor, section, row, number, codePad) {
  return `${floor}-${section}-${pad(String(row), codePad.row)}-${pad(String(number), codePad.seat)}`;
}

/**
 * @param block   설정 파일의 블록
 * @param ctx     { target: v3, settings }
 * @returns { seats, treads, seatBoxes, seatBacks, primitives, occluders }
 */
export function expandBlock(block, ctx) {
  const { settings } = ctx;
  // 열이 쌓이는 방향과 번호 방향의 기준점. 블록에 stepAwayFrom: [x, z]를 주면 그 점을 쓴다.
  const target = block.stepAwayFrom ? fromXZ(block.stepAwayFrom) : ctx.target;
  const depth = block.rows.depth ?? settings.rowDepth;
  // rows.offsets: 열마다 기준선에서 앞 가장자리까지 거리(m). 열 간격이 일정하지 않을 때(통로·테이블석) 쓴다.
  const offsets = Array.isArray(block.rows.offsets) ? block.rows.offsets : null;
  const frontOf = (i) => (offsets ? offsets[i] : i * depth);
  const depthOf = (i) => (offsets ? (i + 1 < offsets.length ? offsets[i + 1] - offsets[i] : depth) : depth);
  const width = block.seats.width ?? settings.seatWidth;
  const setback = depth * (block.rows.eyeSetback ?? settings.eyeSetback);
  const base = block.baseHeight ?? 0;
  const rises = riseList(block.rows, depth);
  const floorY = [base];
  for (let i = 0; i < rises.length; i++) floorY.push(floorY[i] + rises[i]);
  const labels = rowLabels(block.rows);
  const align = block.seats.align || 'center';
  const balcony = block.balcony || null;
  const treadBottom = balcony ? base : Math.min(0, base);

  const rawRows = []; // [{ i, seats: [{pos, facing}] }]
  const treads = [];
  let blockMid;
  const geom = {}; // 발코니 계산용

  const bl = block.baseline;
  // 통로 바닥: 단을 좌석 양옆으로 이만큼 넓혀 구역 사이 틈을 메운다(실내 공연장·영화관만 기본 0.5m)
  const aislePad = block.aislePad ?? settings.aislePad ?? 0;
  if (bl.type === 'line') {
    const F = fromXZ(bl.from);
    const T = fromXZ(bl.to);
    const u = flatNorm(sub(T, F));
    const L = len(flat(sub(T, F)));
    const M = scale(add(F, T), 0.5);
    let n = v3(-u.z, 0, u.x);
    if (dot(n, flat(sub(M, target))) < 0) n = scale(n, -1); // 열은 바라보는 대상에서 멀어지는 쪽으로 쌓인다
    const facing = scale(n, -1);
    const rotY = rotYForAxis(u);
    blockMid = M;
    let maxSpan = 0;
    let maxSpanCenter = 0;

    for (let i = 0; i < block.rows.count; i++) {
      const count = seatsInRow(block.seats.perRow, i, L, width);
      const span = count * width;
      const first =
        align === 'start' ? -L / 2 + width / 2 : align === 'end' ? L / 2 - span + width / 2 : -span / 2 + width / 2;
      const front = frontOf(i);
      const seats = [];
      for (let k = 0; k < count; k++) {
        const along = first + k * width;
        seats.push({ pos: add(add(M, scale(u, along)), scale(n, front + setback)), facing });
      }
      rawRows.push({ i, seats });
      if (!count) continue;
      const centerAlong = first - width / 2 + span / 2;
      if (span > maxSpan) { maxSpan = span; maxSpanCenter = centerAlong; }
      const h = Math.max(0.02, floorY[i] - treadBottom);
      const c = add(add(M, scale(u, centerAlong)), scale(n, front + depthOf(i) / 2));
      treads.push(box(v3(c.x, floorY[i] - h / 2, c.z), v3(span + 2 * aislePad, h, depthOf(i)), rotY, 'riser'));
      if (i === 0) geom.firstRow = { span, centerAlong };
    }
    Object.assign(geom, { kind: 'line', M, u, n, rotY, maxSpan, maxSpanCenter });
  } else {
    const C = fromXZ(bl.center);
    const r0 = bl.radius;
    const a0 = toRad(bl.startDeg);
    const a1 = toRad(bl.endDeg);
    const mid = (a0 + a1) / 2;
    const sgn = Math.sign(a1 - a0);
    const outward = dist(flat(target), flat(C)) < r0;
    const s = outward ? 1 : -1;
    blockMid = add(C, v3(r0 * Math.cos(mid), 0, r0 * Math.sin(mid)));

    // seats.rowArcs: 열마다 [시작°, 끝°]. 주면 그 열의 좌석을 그 호 안에 고르게 펼친다(통로 폭은 좌석 사이에 나눠 들어감)
    const rowArcs = Array.isArray(block.seats.rowArcs) ? block.seats.rowArcs : null;
    const spreadAll = !!block.seats.spread;
    for (let i = 0; i < block.rows.count; i++) {
      const rSeat = r0 + s * (frontOf(i) + setback);
      const rMid = r0 + s * (frontOf(i) + depthOf(i) / 2);
      if (rSeat <= 0.5) throw new Error(`블록 ${block.id}: 안쪽으로 쌓이는 열이 호의 중심을 넘어가요(반지름이나 열 수를 줄이세요).`);
      const ra = rowArcs?.[i];
      const b0 = ra ? toRad(ra[0]) : a0;
      const b1 = ra ? toRad(ra[1]) : a1;
      const spread = spreadAll || !!ra;
      const arcLen = Math.abs(b1 - b0) * rSeat;
      const count = seatsInRow(block.seats.perRow, i, arcLen, width);
      const dTheta = spread && count ? (b1 - b0) / count : (width / rSeat) * sgn;
      const seatLen = Math.max(width, Math.abs(dTheta) * rSeat);
      const seats = [];
      for (let k = 0; k < count; k++) {
        const a = spread ? b0 + (k + 0.5) * dTheta
          : align === 'start' ? a0 + (k + 0.5) * dTheta
            : align === 'end' ? a1 - (count - 1 - k + 0.5) * dTheta
              : mid + (k - (count - 1) / 2) * dTheta;
        const dir = v3(Math.cos(a), 0, Math.sin(a));
        const pos = add(C, scale(dir, rSeat));
        const facing = outward ? scale(dir, -1) : dir;
        seats.push({ pos, facing });
        const tangent = v3(-Math.sin(a), 0, Math.cos(a));
        const h = Math.max(0.02, floorY[i] - treadBottom);
        const c = add(C, scale(dir, rMid));
        treads.push(box(v3(c.x, floorY[i] - h / 2, c.z), v3(seatLen + 2 * aislePad, h, depthOf(i)), rotYForAxis(tangent), 'riser'));
      }
      rawRows.push({ i, seats });
    }
    Object.assign(geom, { kind: 'arc', C, r0, a0, a1, s });
  }

  // 번호 매기기: 관객이 대상을 바라볼 때 왼쪽 → 오른쪽
  const blockFacing = flatNorm(sub(target, blockMid));
  const right = rightOf(blockFacing);
  const step = block.seats.numberStep ?? 1;
  const reverse = block.seats.numbering === 'right-to-left';
  const eyeHeight = block.eyeHeight ?? settings.eyeHeight;

  const seats = [];
  const seatBoxes = [];
  const seatBacks = [];
  // kind: 'wheelchair' = 의자 없이 비워 둔 자리(휠체어석). 열 이름 없이 번호만 부른다
  const wheelchair = block.kind === 'wheelchair';
  for (const row of rawRows) {
    const ordered = row.seats.slice().sort((p, q) => dot(p.pos, right) - dot(q.pos, right));
    if (reverse) ordered.reverse();
    const startNo = Array.isArray(block.seats.numberStart)
      ? block.seats.numberStart[row.i]
      : block.seats.numberStart ?? 1;
    const y = floorY[row.i];
    ordered.forEach((s, k) => {
      const number = startNo + k * step;
      const rowLabel = labels[row.i];
      const code = seatCode(block.floor, block.section, rowLabel, number, settings.codePad);
      const eye = v3(s.pos.x, y + eyeHeight, s.pos.z);
      seats.push({
        seatCode: code,
        label: wheelchair ? `${block.name} ${number}번` : `${block.name} ${rowLabel}열 ${number}번`,
        kind: wheelchair ? 'wheelchair' : 'normal',
        blockId: block.id,
        floor: block.floor,
        section: block.section,
        row: rowLabel,
        rowIndex: row.i,
        number,
        position: v3(s.pos.x, y, s.pos.z),
        eye,
        facing: s.facing,
        rowDepth: row.i > 0 ? frontOf(row.i) - frontOf(row.i - 1) : depthOf(0),
        prevRowEyeY: row.i > 0 ? floorY[row.i - 1] + eyeHeight : null,
      });
      // 의자 = 앉는 부분 + 등받이. 두 배열 모두 좌석 순서와 같아서 인스턴스 번호로 좌석을 찾을 수 있다.
      // 등받이는 열 뒤 가장자리를 넘지 않게 당긴다(열 깊이의 40%가 눈 뒤쪽 공간).
      const rot = rotYForAxis(rightOf(s.facing));
      if (wheelchair) {
        seatBoxes.push(box(v3(s.pos.x, y + 0.01, s.pos.z), v3(width * 0.86, 0.02, Math.min(1.2, depthOf(row.i) * 0.8)), rot, 'seat'));
        seatBacks.push(box(v3(s.pos.x, y + 0.01, s.pos.z), v3(0.01, 0.01, 0.01), rot, 'seat'));
      } else {
        const backOff = Math.max(0.2, Math.min(0.42, depthOf(row.i) * 0.4 - 0.06));
        const cushionDepth = 0.44;
        const sc = sub(s.pos, scale(s.facing, backOff - 0.05 - cushionDepth / 2));
        seatBoxes.push(box(v3(sc.x, y + 0.225, sc.z), v3(width * 0.86, 0.45, cushionDepth), rot, 'seat'));
        const bc = sub(s.pos, scale(s.facing, backOff));
        seatBacks.push(box(v3(bc.x, y + 0.45, bc.z), v3(width * 0.86, 0.9, 0.1), rot, 'seat'));
      }
    });
  }

  // 발코니(위층): 앞 난간과 아래쪽 바닥판. 둘 다 시야를 가리는 물체다.
  const primitives = [];
  const occluders = [];
  if (balcony) {
    // slab: 위층 바닥판 두께, parapet: 막힌 난간벽 높이, parapetOffset: 첫 열 경계에서 난간벽까지 거리
    // rail: 난간벽 위·안쪽의 손잡이 봉 높이(선택). 봉은 지름 5cm 막대로 넣는다(그 사이로는 보인다고 본다)
    const slab = balcony.slab ?? 0.6;
    const parapet = balcony.parapet ?? 0.95;
    const parapetOffset = balcony.parapetOffset ?? 0.08;
    const rail = balcony.rail ?? null;
    const railOffset = balcony.railOffset ?? 0.05;
    const totalDepth = frontOf(block.rows.count - 1) + depthOf(block.rows.count - 1);
    const SOURCE = { slab: '위층 바닥', parapet: '난간벽', rail: '난간 손잡이' };
    if (geom.kind === 'line') {
      const { M, u, n, rotY } = geom;
      const along = add(M, scale(u, geom.firstRow.centerAlong));
      const pc = add(along, scale(n, -parapetOffset - 0.075));
      primitives.push(box(v3(pc.x, base + parapet / 2, pc.z), v3(geom.firstRow.span + 0.4, parapet, 0.15), rotY, 'parapet'));
      if (rail) {
        const rc = add(along, scale(n, -railOffset));
        primitives.push(box(v3(rc.x, base + rail - 0.025, rc.z), v3(geom.firstRow.span + 0.4, 0.05, 0.05), rotY, 'rail'));
      }
      const sc = add(add(M, scale(u, geom.maxSpanCenter)), scale(n, totalDepth / 2 - parapetOffset / 2));
      primitives.push(box(v3(sc.x, base - slab / 2, sc.z), v3(geom.maxSpan + 0.4, slab, totalDepth + parapetOffset + 0.3), rotY, 'slab'));
    } else {
      const { C, r0, a0, a1, s } = geom;
      const chunks = Math.max(1, Math.ceil(Math.abs(a1 - a0) / toRad(10)));
      const dA = (a1 - a0) / chunks;
      const rBack = r0 + s * totalDepth;
      const rOuter = Math.max(r0, rBack);
      for (let c = 0; c < chunks; c++) {
        const am = a0 + (c + 0.5) * dA;
        const dir = v3(Math.cos(am), 0, Math.sin(am));
        const tangent = v3(-Math.sin(am), 0, Math.cos(am));
        const rot = rotYForAxis(tangent);
        const halfSin = Math.sin(Math.abs(dA) / 2);
        const pc = add(C, scale(dir, r0 - s * (parapetOffset + 0.075)));
        primitives.push(box(v3(pc.x, base + parapet / 2, pc.z), v3(2 * r0 * halfSin + 0.05, parapet, 0.15), rot, 'parapet'));
        if (rail) {
          const rc = add(C, scale(dir, r0 - s * railOffset));
          primitives.push(box(v3(rc.x, base + rail - 0.025, rc.z), v3(2 * r0 * halfSin + 0.05, 0.05, 0.05), rot, 'rail'));
        }
        const scc = add(C, scale(dir, (r0 + rBack) / 2));
        primitives.push(box(v3(scc.x, base - slab / 2, scc.z), v3(2 * rOuter * halfSin + 0.2, slab, totalDepth + 0.3), rot, 'slab'));
      }
    }
    occluders.push(...primitives.map((p) => ({ ...p, source: `${block.id} ${SOURCE[p.material]}`, thin: p.material === 'rail' })));
  }

  return { seats, treads, seatBoxes, seatBacks, primitives, occluders };
}
