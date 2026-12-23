// three.js 없이 Canvas 2D로 그리는 간이 렌더러.
// 용도: (1) three.js를 못 불러오는 환경의 대체 화면 (2) 테스트에서 시야를 이미지로 확인.
// 면을 깊이순으로 칠하는 단순한 방식이라 큰 면이 겹치면 순서가 어긋날 수 있다. 실제 서비스 화면은 three.js로 그린다.

import { audienceBoxes } from '../core/audience.js';
import { colorFor } from '../core/palette.js';
import { v3, add, sub, scale, dot, cross, norm, len, rotateY, toRad } from '../core/math.js';

const LIGHT = norm(v3(0.35, 0.85, 0.45));
const NEAR = 0.1;
const FACE_IDX = [
  { idx: [4, 6, 7, 5], n: v3(1, 0, 0) },
  { idx: [0, 1, 3, 2], n: v3(-1, 0, 0) },
  { idx: [2, 3, 7, 6], n: v3(0, 1, 0) },
  { idx: [0, 4, 5, 1], n: v3(0, -1, 0) },
  { idx: [1, 5, 7, 3], n: v3(0, 0, 1) },
  { idx: [0, 2, 6, 4], n: v3(0, 0, -1) },
];

const rgbCache = new Map();
function rgb(hex) {
  if (!rgbCache.has(hex)) {
    const n = parseInt(hex.slice(1), 16);
    rgbCache.set(hex, [(n >> 16) & 255, (n >> 8) & 255, n & 255]);
  }
  return rgbCache.get(hex);
}
function shaded(hex, normal, emissive = false) {
  const [r, g, b] = rgb(hex);
  const k = emissive ? 1 : 0.58 + 0.42 * Math.max(0, dot(normal, LIGHT));
  return `rgb(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b * k)})`;
}

// 배경: sky(야외), dark(실내 공연장), dome(밝은 지붕 아래). settings.backdrop으로 바꿀 수 있다
export const BACKDROPS = { sky: ['#9dbfe0', '#e4edf5'], dark: ['#16171b', '#2a2b31'], dome: ['#c9d0d6', '#eceff1'] };
export function backdropOf(venue) {
  const b = venue.settings.backdrop;
  if (b && BACKDROPS[b]) return b;
  return venue.focus.type === 'pitch' || venue.focus.type === 'diamond' ? 'sky' : 'dark';
}
export function isOutdoor(venue) {
  return backdropOf(venue) === 'sky';
}

// rollDeg: 카메라를 시선 축으로 돌린 각도(+는 반시계, three.js camera.rotateZ와 같은 방향)
function makeCamera(eye, target, fovDeg, w, h, rollDeg = 0) {
  const f = norm(sub(target, eye));
  let r = cross(f, v3(0, 1, 0));
  r = len(r) < 1e-6 ? v3(1, 0, 0) : norm(r);
  let u = cross(r, f);
  if (rollDeg) {
    const c = Math.cos(toRad(rollDeg)), s = Math.sin(toRad(rollDeg));
    [r, u] = [add(scale(r, c), scale(u, s)), sub(scale(u, c), scale(r, s))];
  }
  return { eye, f, r, u, focal: h / 2 / Math.tan(toRad(fovDeg) / 2), w, h };
}

function toCam(cam, p) {
  const d = sub(p, cam.eye);
  return v3(dot(d, cam.r), dot(d, cam.u), dot(d, cam.f));
}

function clipNear(poly) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const ain = a.z >= NEAR;
    const bin = b.z >= NEAR;
    if (ain) out.push(a);
    if (ain !== bin) {
      const t = (NEAR - a.z) / (b.z - a.z);
      out.push(v3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, NEAR));
    }
  }
  return out;
}

function boxCorners(b) {
  const hx = b.size.x / 2, hy = b.size.y / 2, hz = b.size.z / 2;
  const out = [];
  for (let i = 0; i < 8; i++) {
    const sx = i & 4 ? 1 : -1, sy = i & 2 ? 1 : -1, sz = i & 1 ? 1 : -1;
    out.push(add(b.center, rotateY(v3(sx * hx, sy * hy, sz * hz), b.rotY || 0)));
  }
  return out;
}

function prismFaces(center, radius, height, sides) {
  const faces = [];
  const y0 = center.y - height / 2;
  const y1 = center.y + height / 2;
  const ring = (y) => Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2;
    return v3(center.x + radius * Math.cos(a), y, center.z + radius * Math.sin(a));
  });
  const lo = ring(y0);
  const hi = ring(y1);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    const a = ((i + 0.5) / sides) * Math.PI * 2;
    faces.push({ pts: [lo[i], lo[j], hi[j], hi[i]], n: v3(Math.cos(a), 0, Math.sin(a)) });
  }
  faces.push({ pts: hi.slice().reverse(), n: v3(0, 1, 0) });
  return faces;
}

/**
 * @param ctx      CanvasRenderingContext2D
 * @param venue    generateVenue() 결과
 * @param view     { eye, target, fov, width, height, pins: [{ seatCode, color, label }], audience: { exclude: [좌석 코드] } }
 */
export function renderView(ctx, venue, view) {
  const { width: w, height: h } = view;
  const cam = makeCamera(view.eye, view.target, view.fov ?? venue.settings.fov, w, h, view.roll || 0);
  const overrides = venue.settings.colors || {};
  const polys = [];

  const pushFace = (worldPts, normal, hex, layer, emissive = false, cull = false) => {
    if (layer >= 10 || cull) {
      const c = worldPts.reduce((s, p) => add(s, p), v3());
      const center = v3(c.x / worldPts.length, c.y / worldPts.length, c.z / worldPts.length);
      if (dot(normal, sub(cam.eye, center)) <= 0) return; // 뒷면
    }
    const camPts = clipNear(worldPts.map((p) => toCam(cam, p)));
    if (camPts.length < 3) return;
    const pts = camPts.map((p) => [w / 2 + (p.x / p.z) * cam.focal, h / 2 - (p.y / p.z) * cam.focal]);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, depth = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = pts[i];
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      depth += camPts[i].z;
    }
    if (maxX < 0 || minX > w || maxY < 0 || minY > h) return;
    polys.push({ pts, depth: depth / pts.length, fill: shaded(hex, normal, emissive), layer });
  };

  const pushBox = (b, hex) => {
    const c = boxCorners(b);
    for (const f of FACE_IDX) pushFace(f.idx.map((i) => c[i]), rotateY(f.n, b.rotY || 0), hex, b.layer ?? 10, b.material === 'screen');
  };

  for (const p of venue.primitives) {
    const hex = colorFor(p.material, overrides);
    if (p.kind === 'box') {
      if (p.layer < 10) {
        const c = boxCorners(p);
        pushFace([2, 3, 7, 6].map((i) => c[i]), v3(0, 1, 0), hex, p.layer);
      } else pushBox(p, hex);
    } else if (p.kind === 'panel') {
      pushFace(p.points, p.normal, hex, p.layer, false, true); // 안쪽에서만 보이는 벽·천장
    } else if (p.kind === 'polygon') {
      pushFace(p.points.map(([x, z]) => v3(x, p.y, z)), v3(0, 1, 0), hex, p.layer);
    } else if (p.kind === 'cylinder') {
      for (const f of prismFaces(p.center, p.radius, p.height, 10)) pushFace(f.pts, f.n, hex, 10);
    } else if (p.kind === 'figure') {
      const c = v3(p.base.x, p.base.y + p.height / 2, p.base.z);
      for (const f of prismFaces(c, 0.22, p.height, 8)) pushFace(f.pts, f.n, hex, 10);
    }
  }

  const manySeats = venue.instances.seats.length > 9000;
  const seatHex = colorFor('seat', overrides);
  const treadHex = manySeats ? seatHex : colorFor('riser', overrides);
  for (const b of venue.instances.treads) pushBox(b, treadHex);
  if (!manySeats) {
    for (const b of venue.instances.seats) pushBox(b, seatHex);
    for (const b of venue.instances.seatBacks || []) pushBox(b, seatHex);
  }
  if (view.audience && !manySeats) {
    const people = audienceBoxes(venue, view.audience);
    const hex = colorFor('audience', overrides);
    for (const b of people.torsos) pushBox(b, hex);
    for (const b of people.heads) pushBox(b, hex);
  }

  const flats = polys.filter((p) => p.layer < 10).sort((a, b) => a.layer - b.layer || b.depth - a.depth);
  const solids = polys.filter((p) => p.layer >= 10).sort((a, b) => b.depth - a.depth);

  // 배경
  const g = ctx.createLinearGradient(0, 0, 0, h);
  const [top, bottom] = BACKDROPS[backdropOf(venue)];
  g.addColorStop(0, top); g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  ctx.lineJoin = 'round';
  for (const p of [...flats, ...solids]) {
    ctx.beginPath();
    ctx.moveTo(p.pts[0][0], p.pts[0][1]);
    for (let i = 1; i < p.pts.length; i++) ctx.lineTo(p.pts[i][0], p.pts[i][1]);
    ctx.closePath();
    ctx.fillStyle = p.fill;
    ctx.fill();
    ctx.strokeStyle = p.fill; // 면 사이 틈 메우기
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }

  // 좌석 표시 핀(전체 보기에서 A·B 자리)
  for (const pin of view.pins || []) {
    const seat = venue.getSeat(pin.seatCode);
    if (!seat) continue;
    const a = toCam(cam, seat.eye);
    const top = toCam(cam, v3(seat.eye.x, seat.eye.y + Math.max(3, venue.bounds.maxY * 0.25), seat.eye.z));
    if (a.z < NEAR || top.z < NEAR) continue;
    const ax = w / 2 + (a.x / a.z) * cam.focal, ay = h / 2 - (a.y / a.z) * cam.focal;
    const tx = w / 2 + (top.x / top.z) * cam.focal, ty = h / 2 - (top.y / top.z) * cam.focal;
    ctx.strokeStyle = pin.color;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.fillStyle = pin.color;
    ctx.beginPath(); ctx.arc(tx, ty, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(pin.label, tx, ty + 0.5);
  }
  return { polygons: polys.length };
}
