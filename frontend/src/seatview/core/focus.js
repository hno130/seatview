// 관객이 바라보는 대상 5종: 공연장 무대, 영화관 스크린, 야구장 다이아몬드, 축구장 피치, 체육관 코트/무대.
//
// 각 빌더는 같은 모양의 결과를 돌려준다.
//   primitives      렌더링할 형상(박스·원기둥·사람 모형·바닥 다각형)
//   occluders       시야를 가리는 박스(가려짐 비율 계산에 쓴다)
//   target          카메라가 바라볼 점(비교 화면의 두 자리가 같은 점을 본다)
//   samples         가려짐을 검사할 대상 위 점들
//   sightlineEdge   앞사람 가림(C값) 계산에 쓰는 '가장 가까운 대상 가장자리' 점
//   coveragePoints  대상이 시야에서 차지하는 가로 각도를 잴 점들
//   reference       크기 비교용 기준(배우·선수 키, 스크린 높이)
//   mapShapes       좌석 배치도에 그릴 대상의 윤곽

import { v3, add, scale, rotateY, toRad, clamp, closestOnSegment, dist } from './math.js';

// 바닥 형상은 층(layer) 순서대로 그린다. 10 이상은 입체.
export const LAYER = { ground: 0, surface: 1, dirt: 2, inner: 3, marking: 4, solid: 10 };
const flatY = (layer) => 0.004 * layer; // 바닥 층끼리 겹쳐 깜빡이지 않도록 아주 조금씩 띄운다

const box = (center, size, material, opts = {}) => ({
  kind: 'box', center, size, rotY: opts.rotY || 0, material, layer: opts.layer ?? LAYER.solid,
});
const flatBox = (cx, cz, sx, sz, material, layer, rotY = 0) =>
  box(v3(cx, flatY(layer) - 0.01, cz), v3(sx, 0.02, sz), material, { layer, rotY });
const polygon = (points, material, layer) => ({ kind: 'polygon', points, y: flatY(layer), material, layer });
const cylinder = (center, radius, height, material) => ({ kind: 'cylinder', center, radius, height, material, layer: LAYER.solid });
const figure = (x, y, z, height) => ({ kind: 'figure', base: v3(x, y, z), height, material: 'figure', layer: LAYER.solid });

/** 선분(xz 두 점) 하나를 바닥 선 박스로 */
function lineBox(a, b, material = 'line', width = 0.12) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const length = Math.hypot(dx, dz);
  return flatBox((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, length, width, material, LAYER.marking, Math.atan2(-dz, dx));
}

function grid(nx, nz, fx, fz) {
  const pts = [];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const s = nx === 1 ? 0.5 : i / (nx - 1);
      const t = nz === 1 ? 0.5 : j / (nz - 1);
      pts.push([fx(s), fz(t)]);
    }
  }
  return pts;
}

function floorAndHeadSamples(pts, floorY, headY) {
  const out = [];
  for (const [x, z] of pts) {
    out.push({ p: v3(x, floorY + 0.05, z), part: 'floor' });
    out.push({ p: v3(x, headY, z), part: 'figure' });
  }
  return out;
}

const toV3 = (t, fallback) => (t ? v3(t.x ?? fallback.x, t.y ?? fallback.y, t.z ?? fallback.z) : fallback);

// ───────────────────────── 공연장 무대 ─────────────────────────
function proscenium(p) {
  // front: 무대 앞 가장자리의 z(기본 0). 오케스트라 피트를 열면 가장자리가 무대 쪽(-z)으로 들어간다.
  // depth는 앞 가장자리에서 무대 뒷벽까지, apron은 앞 가장자리에서 프로시니엄까지 거리.
  const stage = { width: 20, depth: 14, height: 1.0, actingDepth: 8, apron: 1.5, front: 0, ...p.stage };
  const opening = { width: 14, height: 8, ...p.opening };
  const frame = { sideWidth: 5, headerHeight: 4, thickness: 0.6, ...p.frame };
  const fig = p.figureHeight ?? 1.7;
  const h = stage.height;
  const fz = stage.front;
  const pz = fz - stage.apron;
  const top = h + opening.height + frame.headerHeight;
  const target = toV3(p.target, v3(0, h + 1.6, pz - stage.actingDepth / 2));

  const stageBox = box(v3(0, h / 2, fz - stage.depth / 2), v3(stage.width, h, stage.depth), 'stage');
  const sideX = opening.width / 2 + frame.sideWidth / 2;
  const left = box(v3(-sideX, top / 2, pz), v3(frame.sideWidth, top, frame.thickness), 'wall');
  const right = box(v3(sideX, top / 2, pz), v3(frame.sideWidth, top, frame.thickness), 'wall');
  const header = box(v3(0, h + opening.height + frame.headerHeight / 2, pz),
    v3(opening.width + 0.02, frame.headerHeight, frame.thickness), 'wall');
  const back = box(v3(0, top / 2, fz - stage.depth - 0.2), v3(stage.width + 2, top, 0.3), 'backwall');

  const ow = opening.width;
  const figures = [-0.3, 0, 0.3].map((f) => figure(f * ow, h, target.z, fig));
  const pts = grid(7, 4, (s) => (-0.45 + 0.9 * s) * ow, (t) => pz - 0.5 - t * (stage.actingDepth - 0.5));

  return {
    lookLabel: '무대 중심',
    // 객석 벽·천장(generate.js의 hallShell)이 맞닿을 프로시니엄 벽의 위치
    hallAnchor: { z: pz + frame.thickness / 2, top, halfWidth: ow / 2 + frame.sideWidth, backZ: fz - stage.depth - 25 },
    primitives: [stageBox, left, right, header, back, ...figures],
    occluders: [
      { ...stageBox, source: '무대 단(앞줄에서 무대 바닥이 가려짐)' },
      { ...left, source: '프로시니엄 왼쪽 벽' },
      { ...right, source: '프로시니엄 오른쪽 벽' },
      { ...header, source: '프로시니엄 윗부분' },
    ],
    target,
    samples: [
      ...floorAndHeadSamples(pts, h, h + fig * 0.93),
      // 무대 윗부분(세트·조명). 위층 바닥 아래 뒷자리에서 잘리는지 보기 위한 점
      ...[0, 1, 2, 3, 4, 5, 6].map((i) => ({ p: v3((-0.45 + 0.15 * i) * ow, h + opening.height * 0.85, pz - 1), part: 'upper' })),
    ],
    sightlineEdge: (eye) => v3(clamp(eye.x, -stage.width / 2, stage.width / 2), h, fz),
    coveragePoints: [v3(-ow / 2, h + opening.height / 2, pz), v3(ow / 2, h + opening.height / 2, pz)],
    reference: { label: '배우', bottom: v3(target.x, h, target.z), top: v3(target.x, h + fig, target.z) },
    // 사진 역산용 기준점(객석에서 볼 때 왼쪽 = -x)
    landmarks: {
      'opening-TL': { p: v3(-ow / 2, h + opening.height, pz), label: '프로시니엄 왼쪽 위 모서리' },
      'opening-TR': { p: v3(ow / 2, h + opening.height, pz), label: '프로시니엄 오른쪽 위 모서리' },
      'opening-BL': { p: v3(-ow / 2, h, pz), label: '프로시니엄 왼쪽 아래(무대 바닥과 만나는 곳)' },
      'opening-BR': { p: v3(ow / 2, h, pz), label: '프로시니엄 오른쪽 아래(무대 바닥과 만나는 곳)' },
      'stage-front-C': { p: v3(0, h, fz), label: '무대 앞 가장자리 가운데' },
    },
    // 끝점을 모르고 선 위의 아무 점이나 찍을 때 쓰는 기준선
    landmarkLines: {
      'opening-top': { a: v3(-ow / 2, h + opening.height, pz), b: v3(ow / 2, h + opening.height, pz), label: '프로시니엄 윗변' },
      'opening-left': { a: v3(-ow / 2, h, pz), b: v3(-ow / 2, h + opening.height, pz), label: '프로시니엄 왼쪽 변' },
      'opening-right': { a: v3(ow / 2, h, pz), b: v3(ow / 2, h + opening.height, pz), label: '프로시니엄 오른쪽 변' },
      'opening-floor': { a: v3(-ow / 2, h, pz), b: v3(ow / 2, h, pz), label: '프로시니엄 선의 무대 바닥' },
      'stage-front': { a: v3(-ow / 2, h, fz), b: v3(ow / 2, h, fz), label: '무대 앞 가장자리' },
    },
    mapShapes: [
      { points: [[-stage.width / 2, fz], [stage.width / 2, fz], [stage.width / 2, fz - stage.depth], [-stage.width / 2, fz - stage.depth]], material: 'stage' },
      { points: [[-ow / 2 - frame.sideWidth, pz], [-ow / 2, pz]], material: 'wall', open: true },
      { points: [[ow / 2, pz], [ow / 2 + frame.sideWidth, pz]], material: 'wall', open: true },
    ],
  };
}

// ───────────────────────── 영화관 스크린 ─────────────────────────
function screen(p) {
  const sc = { width: 10, height: 4.2, bottom: 1.0, z: 0, ...p.screen };
  const room = p.room ? { width: 14, depth: 18, height: 7, ...p.room } : null;
  const target = toV3(p.target, v3(0, sc.bottom + sc.height / 2, sc.z));
  const prims = [box(v3(0, sc.bottom + sc.height / 2, sc.z - 0.05), v3(sc.width, sc.height, 0.1), 'screen')];
  if (room) {
    const z0 = sc.z - 1;
    const zc = z0 + room.depth / 2;
    prims.push(box(v3(-room.width / 2, room.height / 2, zc), v3(0.2, room.height, room.depth), 'roomwall'));
    prims.push(box(v3(room.width / 2, room.height / 2, zc), v3(0.2, room.height, room.depth), 'roomwall'));
    prims.push(box(v3(0, room.height / 2, z0 - 0.1), v3(room.width, room.height, 0.2), 'backwall'));
  }
  const pts = grid(7, 4, (s) => (-0.48 + 0.96 * s) * sc.width, (t) => t);
  const samples = pts.map(([x, t]) => ({ p: v3(x, sc.bottom + 0.05 + t * (sc.height - 0.1), sc.z + 0.02), part: 'screen' }));
  return {
    lookLabel: '스크린 중심',
    primitives: prims,
    occluders: [],
    target,
    samples,
    sightlineEdge: (eye) => v3(clamp(eye.x, -sc.width / 2, sc.width / 2), sc.bottom, sc.z),
    coveragePoints: [v3(-sc.width / 2, target.y, sc.z), v3(sc.width / 2, target.y, sc.z)],
    reference: { label: '스크린', bottom: v3(0, sc.bottom, sc.z), top: v3(0, sc.bottom + sc.height, sc.z) },
    landmarks: {
      'screen-TL': { p: v3(-sc.width / 2, sc.bottom + sc.height, sc.z), label: '스크린 왼쪽 위 모서리' },
      'screen-TR': { p: v3(sc.width / 2, sc.bottom + sc.height, sc.z), label: '스크린 오른쪽 위 모서리' },
      'screen-BL': { p: v3(-sc.width / 2, sc.bottom, sc.z), label: '스크린 왼쪽 아래 모서리' },
      'screen-BR': { p: v3(sc.width / 2, sc.bottom, sc.z), label: '스크린 오른쪽 아래 모서리' },
      'screen-BC': { p: v3(0, sc.bottom, sc.z), label: '스크린 아래 가운데' },
    },
    landmarkLines: {
      'screen-top': { a: v3(-sc.width / 2, sc.bottom + sc.height, sc.z), b: v3(sc.width / 2, sc.bottom + sc.height, sc.z), label: '스크린 윗변' },
      'screen-bottom': { a: v3(-sc.width / 2, sc.bottom, sc.z), b: v3(sc.width / 2, sc.bottom, sc.z), label: '스크린 아랫변' },
      'screen-left': { a: v3(-sc.width / 2, sc.bottom, sc.z), b: v3(-sc.width / 2, sc.bottom + sc.height, sc.z), label: '스크린 왼쪽 변' },
      'screen-right': { a: v3(sc.width / 2, sc.bottom, sc.z), b: v3(sc.width / 2, sc.bottom + sc.height, sc.z), label: '스크린 오른쪽 변' },
    },
    mapShapes: [{ points: [[-sc.width / 2, sc.z], [sc.width / 2, sc.z]], material: 'screen', open: true }],
  };
}

// ───────────────────────── 축구장 피치 ─────────────────────────
function pitch(p) {
  const L = p.length ?? 105;
  const W = p.width ?? 68;
  const fig = p.figureHeight ?? 1.8;
  const margin = p.margin ?? 4;
  const target = toV3(p.target, v3(0, 0, 0));
  const hl = L / 2;
  const hw = W / 2;
  const prims = [flatBox(0, 0, L + margin * 2, W + margin * 2, 'grass', LAYER.ground)];
  // 줄무늬 잔디
  const stripes = 12;
  for (let i = 0; i < stripes; i += 2) {
    const w = L / stripes;
    prims.push(flatBox(-hl + w * (i + 0.5), 0, w, W, 'grassStripe', LAYER.surface));
  }
  const lines = [
    [[-hl, -hw], [hl, -hw]], [[-hl, hw], [hl, hw]], [[-hl, -hw], [-hl, hw]], [[hl, -hw], [hl, hw]], [[0, -hw], [0, hw]],
  ];
  for (const sgn of [-1, 1]) {
    const gx = sgn * hl;
    const px = sgn * (hl - 16.5);
    const ax = sgn * (hl - 5.5);
    lines.push([[px, -20.16], [px, 20.16]], [[gx, -20.16], [px, -20.16]], [[gx, 20.16], [px, 20.16]]);
    lines.push([[ax, -9.16], [ax, 9.16]], [[gx, -9.16], [ax, -9.16]], [[gx, 9.16], [ax, 9.16]]);
  }
  const seg = 28;
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    const b = ((i + 1) / seg) * Math.PI * 2;
    lines.push([[9.15 * Math.cos(a), 9.15 * Math.sin(a)], [9.15 * Math.cos(b), 9.15 * Math.sin(b)]]);
  }
  for (const [a, b] of lines) prims.push(lineBox(a, b));
  // 골대(폭 7.32m, 높이 2.44m)
  for (const sgn of [-1, 1]) {
    const x = sgn * (hl + 0.3);
    prims.push(box(v3(x, 1.22, -3.66), v3(0.12, 2.44, 0.12), 'goal'));
    prims.push(box(v3(x, 1.22, 3.66), v3(0.12, 2.44, 0.12), 'goal'));
    prims.push(box(v3(x, 2.44, 0), v3(0.12, 0.12, 7.44), 'goal'));
  }
  const players = [[0, 0], [-20, -12], [-20, 12], [18, -8], [18, 14], [-40, 0], [40, 0], [-8, 22], [9, -24]];
  prims.push(...players.map(([x, z]) => figure(x, 0, z, fig)));

  const pts = grid(9, 5, (s) => (-0.48 + 0.96 * s) * L, (t) => (-0.48 + 0.96 * t) * W);
  return {
    lookLabel: '센터 서클',
    primitives: prims,
    occluders: [],
    target,
    samples: floorAndHeadSamples(pts, 0, fig * 0.93),
    sightlineEdge: (eye) => v3(clamp(eye.x, -hl, hl), 0, clamp(eye.z, -hw, hw)),
    coveragePoints: [v3(-hl, 0, -hw), v3(hl, 0, -hw), v3(hl, 0, hw), v3(-hl, 0, hw)],
    reference: { label: '선수', bottom: v3(target.x, 0, target.z), top: v3(target.x, fig, target.z) },
    landmarks: pitchLandmarks(hl, hw),
    landmarkLines: pitchLines(hl, hw),
    mapShapes: [{ points: [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]], material: 'grass' }],
  };
}

// 피치 기준점. 이름의 +x/-x, +z/-z는 모델 좌표의 방향이다(골라인은 x = ±hl, 터치라인은 z = ±hw).
// 실제 경기장의 동서남북과는 설정 파일마다 다르니, 사진을 찍은 스탠드가 모델에서 어느 쪽인지 먼저 정한다.
function pitchLandmarks(hl, hw) {
  const L = {};
  const put = (id, x, y, z, label) => { L[id] = { p: v3(x, y, z), label }; };
  for (const [sx, x] of [['+x', hl], ['-x', -hl]]) {
    for (const [sz, z] of [['+z', hw], ['-z', -hw]]) put(`corner${sx}${sz}`, x, 0, z, `코너(${sx}, ${sz})`);
  }
  for (const [sz, z] of [['+z', hw], ['-z', -hw]]) put(`half${sz}`, 0, 0, z, `하프라인과 터치라인이 만나는 곳(${sz})`);
  put('center', 0, 0, 0, '센터 마크');
  for (const [sx, s] of [['+x', 1], ['-x', -1]]) {
    const gx = s * hl;
    for (const [sz, z] of [['+z', 1], ['-z', -1]]) {
      put(`pbox${sx}${sz}`, s * (hl - 16.5), 0, z * 20.16, `페널티 박스 앞 모서리(${sx}, ${sz})`);
      put(`pbox${sx}${sz}-goal`, gx, 0, z * 20.16, `페널티 박스 옆선이 골라인과 만나는 곳(${sx}, ${sz})`);
      put(`gbox${sx}${sz}`, s * (hl - 5.5), 0, z * 9.16, `골 에어리어 앞 모서리(${sx}, ${sz})`);
      put(`gbox${sx}${sz}-goal`, gx, 0, z * 9.16, `골 에어리어 옆선이 골라인과 만나는 곳(${sx}, ${sz})`);
      put(`post${sx}${sz}`, gx, 0, z * 3.66, `골대 기둥 아래(${sx}, ${sz})`);
      put(`post${sx}${sz}-top`, gx, 2.44, z * 3.66, `골대 기둥 위(${sx}, ${sz})`);
    }
    put(`pspot${sx}`, s * (hl - 11), 0, 0, `페널티 마크(${sx})`);
  }
  return L;
}

function pitchLines(hl, hw) {
  const L = {};
  const put = (id, a, b, label) => { L[id] = { a: v3(a[0], 0, a[1]), b: v3(b[0], 0, b[1]), label }; };
  put('touch+z', [-hl, hw], [hl, hw], '터치라인(+z)');
  put('touch-z', [-hl, -hw], [hl, -hw], '터치라인(-z)');
  put('goal+x', [hl, -hw], [hl, hw], '골라인(+x)');
  put('goal-x', [-hl, -hw], [-hl, hw], '골라인(-x)');
  put('halfway', [0, -hw], [0, hw], '하프라인');
  for (const [sx, s] of [['+x', 1], ['-x', -1]]) {
    put(`pbox${sx}-front`, [s * (hl - 16.5), -20.16], [s * (hl - 16.5), 20.16], `페널티 박스 앞선(${sx})`);
    put(`pbox${sx}+z`, [s * hl, 20.16], [s * (hl - 16.5), 20.16], `페널티 박스 옆선(${sx}, +z)`);
    put(`pbox${sx}-z`, [s * hl, -20.16], [s * (hl - 16.5), -20.16], `페널티 박스 옆선(${sx}, -z)`);
    put(`gbox${sx}-front`, [s * (hl - 5.5), -9.16], [s * (hl - 5.5), 9.16], `골 에어리어 앞선(${sx})`);
    put(`gbox${sx}+z`, [s * hl, 9.16], [s * (hl - 5.5), 9.16], `골 에어리어 옆선(${sx}, +z)`);
    put(`gbox${sx}-z`, [s * hl, -9.16], [s * (hl - 5.5), -9.16], `골 에어리어 옆선(${sx}, -z)`);
  }
  return L;
}

// ───────────────────────── 야구장 다이아몬드 ─────────────────────────
// 홈플레이트가 원점, 중견수 방향이 -z. 1루 쪽(우익)이 +x.
function diamond(p) {
  const B = p.baseDistance ?? 27.43; // 베이스 간 거리 90피트
  const moundDist = p.moundDistance ?? 18.44; // 투수판까지 60피트 6인치
  const fence = { left: 100, center: 120, right: 100, height: 3, ...p.fence };
  const fig = p.figureHeight ?? 1.8;
  const dir = (deg) => v3(Math.sin(toRad(deg)), 0, -Math.cos(toRad(deg)));
  const fenceDist = (deg) => {
    const side = deg >= 0 ? fence.right : fence.left;
    return fence.center + (side - fence.center) * (Math.abs(deg) / 45) ** 2;
  };
  const fencePt = (deg) => add(v3(), scale(dir(deg), fenceDist(deg)));
  const half = B / Math.SQRT2; // 홈~2루 거리의 절반
  const target = toV3(p.target, v3(0, 1.0, -moundDist / 2));

  const maxD = Math.max(fence.left, fence.center, fence.right);
  const prims = [flatBox(0, -maxD * 0.45, maxD * 1.6, maxD * 1.3, 'grass', LAYER.ground)];
  const fairPts = [[0, 0]];
  for (let d = -45; d <= 45; d += 3) {
    const f = fencePt(d);
    fairPts.push([f.x, f.z]);
  }
  prims.push(polygon(fairPts, 'grassStripe', LAYER.surface));
  const dirtR = half + 4;
  prims.push(polygon([[0, 4], [dirtR, -half], [0, -half - dirtR], [-dirtR, -half]], 'dirt', LAYER.dirt));
  const inR = half - 3;
  prims.push(polygon([[0, -3 - 1.5], [inR, -half], [0, -half - inR], [-inR, -half]], 'grass', LAYER.inner));
  // 파울 라인
  prims.push(lineBox([0, 0], [fencePt(45).x, fencePt(45).z]));
  prims.push(lineBox([0, 0], [fencePt(-45).x, fencePt(-45).z]));
  // 베이스·마운드
  const bases = [[half, -half], [0, -2 * half], [-half, -half]];
  for (const [x, z] of bases) prims.push(box(v3(x, 0.05, z), v3(0.4, 0.1, 0.4), 'base', { rotY: Math.PI / 4 }));
  prims.push(box(v3(0, 0.03, 0), v3(0.43, 0.06, 0.43), 'base', { rotY: Math.PI / 4 }));
  prims.push(cylinder(v3(0, 0.125, -moundDist), 2.74, 0.25, 'dirt'));
  // 펜스
  for (let d = -45; d < 45; d += 3) {
    const a = fencePt(d);
    const b = fencePt(d + 3);
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    prims.push(box(v3((a.x + b.x) / 2, fence.height / 2, (a.z + b.z) / 2), v3(Math.hypot(dx, dz) + 0.05, fence.height, 0.3), 'fence', { rotY: Math.atan2(-dz, dx) }));
  }
  // 폴대
  const poles = [fencePt(-45), fencePt(45)].map((f) => cylinder(v3(f.x, 12.5, f.z), 0.25, 25, 'pole'));
  prims.push(...poles);
  // 선수
  const players = [[0, 0.9], [0, -moundDist], [half + 1, -half - 2], [3, -2 * half + 4], [-half - 1, -half - 2], [-9, -2 * half + 4],
    [fencePt(-30).x * 0.75, fencePt(-30).z * 0.75], [0, -fence.center * 0.75], [fencePt(30).x * 0.75, fencePt(30).z * 0.75]];
  prims.push(...players.map(([x, z]) => figure(x, 0, z, fig)));

  // 내야: 홈 + s·(1루 방향) + t·(3루 방향)
  const infield = [];
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 6; j++) {
      const s = 0.08 + (0.84 * i) / 5;
      const t = 0.08 + (0.84 * j) / 5;
      infield.push([(s - t) * half, -(s + t) * half]);
    }
  }
  const outfield = [-36, -24, -12, 0, 12, 24, 36].map((d) => {
    const f = fencePt(d);
    return [f.x * 0.72, f.z * 0.72];
  });
  const samples = [
    ...floorAndHeadSamples(infield, 0, fig * 0.93),
    ...floorAndHeadSamples(outfield, 0, fig * 0.93),
  ];
  const leftEnd = fencePt(-45);
  const rightEnd = fencePt(45);
  return {
    lookLabel: '홈–마운드 사이',
    primitives: prims,
    occluders: poles.map((c, i) => ({ kind: 'box', center: c.center, size: v3(0.5, c.height, 0.5), rotY: 0, source: i === 0 ? '좌측 폴대' : '우측 폴대' })),
    target,
    samples,
    sightlineEdge: (eye) => {
      // 펜스 너머(외야석)에서는 펜스 꼭대기가 앞쪽 가장자리다
      const bearing = Math.atan2(eye.x, -eye.z) / (Math.PI / 180);
      if (Math.abs(bearing) <= 45 && Math.hypot(eye.x, eye.z) > fenceDist(bearing)) {
        const f = fencePt(bearing);
        return v3(f.x, fence.height, f.z);
      }
      const o = v3();
      const a = closestOnSegment(eye, o, leftEnd);
      const b = closestOnSegment(eye, o, rightEnd);
      const best = dist(eye, a) < dist(eye, b) ? a : b;
      return v3(best.x, 0, best.z);
    },
    coveragePoints: [v3(), leftEnd, fencePt(0), rightEnd],
    reference: { label: '선수', bottom: v3(target.x, 0, target.z), top: v3(target.x, fig, target.z) },
    landmarks: {
      home: { p: v3(0, 0, 0), label: '홈플레이트' },
      '1B': { p: v3(half, 0, -half), label: '1루 베이스' },
      '2B': { p: v3(0, 0, -2 * half), label: '2루 베이스' },
      '3B': { p: v3(-half, 0, -half), label: '3루 베이스' },
      mound: { p: v3(0, 0.25, -moundDist), label: '투수판' },
      'pole-L': { p: v3(leftEnd.x, 0, leftEnd.z), label: '좌측 폴대 아래' },
      'pole-R': { p: v3(rightEnd.x, 0, rightEnd.z), label: '우측 폴대 아래' },
      'fence-L-top': { p: v3(leftEnd.x, fence.height, leftEnd.z), label: '좌측 폴대 쪽 펜스 위' },
      'fence-R-top': { p: v3(rightEnd.x, fence.height, rightEnd.z), label: '우측 폴대 쪽 펜스 위' },
      'fence-C': { p: v3(0, 0, -fence.center), label: '가운데 펜스 아래' },
      'fence-C-top': { p: v3(0, fence.height, -fence.center), label: '가운데 펜스 위' },
    },
    landmarkLines: {
      'foul-L': { a: v3(0, 0, 0), b: v3(leftEnd.x, 0, leftEnd.z), label: '3루 쪽 파울라인' },
      'foul-R': { a: v3(0, 0, 0), b: v3(rightEnd.x, 0, rightEnd.z), label: '1루 쪽 파울라인' },
      'baseline-1B-2B': { a: v3(half, 0, -half), b: v3(0, 0, -2 * half), label: '1루–2루 사이 선' },
      'baseline-2B-3B': { a: v3(0, 0, -2 * half), b: v3(-half, 0, -half), label: '2루–3루 사이 선' },
    },
    mapShapes: [
      { points: fairPts, material: 'grassStripe' },
      { points: [[0, 0], [half, -half], [0, -2 * half], [-half, -half]], material: 'dirt' },
    ],
  };
}

// ───────────────────────── 체육관 코트 / 공연 무대 ─────────────────────────
// stage가 있으면 공연 배치, 없으면 경기 배치. stage는 공연(회차) 데이터에 속한다.
function court(p) {
  const c = { length: 40, width: 20, ...p.court };
  const margin = p.margin ?? 6;
  const fig = p.figureHeight ?? 1.7;
  const hl = c.length / 2;
  const hw = c.width / 2;
  const prims = [
    flatBox(0, 0, c.length + margin * 2, c.width + margin * 2, 'floor', LAYER.ground),
    flatBox(0, 0, c.length, c.width, 'court', LAYER.surface),
  ];
  for (const [a, b] of [[[-hl, -hw], [hl, -hw]], [[-hl, hw], [hl, hw]], [[-hl, -hw], [-hl, hw]], [[hl, -hw], [hl, hw]], [[0, -hw], [0, hw]]]) {
    prims.push(lineBox(a, b, 'courtLine', 0.08));
  }

  if (p.stage) {
    const s = { x: 0, z: 0, width: 18, depth: 10, height: 1.8, backWallHeight: 8, rotYDeg: 0, ...p.stage };
    const rot = toRad(s.rotYDeg);
    const C = v3(s.x, 0, s.z);
    const W = (lx, ly, lz) => add(C, rotateY(v3(lx, ly, lz), rot));
    const stageBox = { kind: 'box', center: W(0, s.height / 2, 0), size: v3(s.width, s.height, s.depth), rotY: rot, material: 'stage', layer: LAYER.solid };
    const wall = { kind: 'box', center: W(0, s.height + s.backWallHeight / 2, -s.depth / 2 - 0.3), size: v3(s.width, s.backWallHeight, 0.4), rotY: rot, material: 'screen', layer: LAYER.solid };
    const target = toV3(p.target, W(0, s.height + 1.6, -s.depth * 0.15));
    const figs = [-0.3, 0, 0.3].map((f) => {
      const b = W(f * s.width, s.height, -s.depth * 0.15);
      return figure(b.x, b.y, b.z, fig);
    });
    const pts = grid(7, 4, (u) => (-0.45 + 0.9 * u) * s.width, (t) => (0.4 - 0.8 * t) * s.depth).map(([lx, lz]) => {
      const w = W(lx, 0, lz);
      return [w.x, w.z];
    });
    const fl = W(-s.width / 2, s.height, s.depth / 2);
    const fr = W(s.width / 2, s.height, s.depth / 2);
    const corners = [W(-s.width / 2, 0, s.depth / 2), W(s.width / 2, 0, s.depth / 2), W(s.width / 2, 0, -s.depth / 2), W(-s.width / 2, 0, -s.depth / 2)];
    return {
      lookLabel: '무대 중심',
      primitives: [...prims, stageBox, wall, ...figs],
      occluders: [{ ...stageBox, source: '무대 단' }, { ...wall, source: '무대 뒤 스크린' }],
      target,
      samples: floorAndHeadSamples(pts, s.height, s.height + fig * 0.93),
      sightlineEdge: (eye) => {
        const q = closestOnSegment(eye, fl, fr);
        return v3(q.x, s.height, q.z);
      },
      coveragePoints: [fl, fr],
      reference: { label: '출연자', bottom: v3(target.x, s.height, target.z), top: v3(target.x, s.height + fig, target.z) },
      landmarkLines: { ...courtLines(hl, hw), 'stage-front': { a: fl, b: fr, label: '무대 앞 가장자리' } },
      landmarks: { ...courtLandmarks(hl, hw), 'stage-front-L': { p: fl, label: '무대 앞 왼쪽 모서리(무대에서 볼 때 오른쪽)' }, 'stage-front-R': { p: fr, label: '무대 앞 오른쪽 모서리' } },
      mapShapes: [
        { points: [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]], material: 'court' },
        { points: corners.map((q) => [q.x, q.z]), material: 'stage' },
      ],
    };
  }

  const target = toV3(p.target, v3(0, 0, 0));
  const players = [[0, 0], [-8, -4], [-8, 4], [8, -3], [8, 5], [-15, 0], [15, 0]];
  prims.push(...players.map(([x, z]) => figure(x, 0, z, fig)));
  const pts = grid(7, 4, (s) => (-0.45 + 0.9 * s) * c.length, (t) => (-0.45 + 0.9 * t) * c.width);
  return {
    lookLabel: '코트 중심',
    primitives: prims,
    occluders: [],
    target,
    samples: floorAndHeadSamples(pts, 0, fig * 0.93),
    sightlineEdge: (eye) => v3(clamp(eye.x, -hl, hl), 0, clamp(eye.z, -hw, hw)),
    coveragePoints: [v3(-hl, 0, -hw), v3(hl, 0, -hw), v3(hl, 0, hw), v3(-hl, 0, hw)],
    reference: { label: '선수', bottom: v3(target.x, 0, target.z), top: v3(target.x, fig, target.z) },
    landmarks: courtLandmarks(hl, hw),
    landmarkLines: courtLines(hl, hw),
    mapShapes: [{ points: [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]], material: 'court' }],
  };
}

function courtLines(hl, hw) {
  const L = {};
  const put = (id, a, b, label) => { L[id] = { a: v3(a[0], 0, a[1]), b: v3(b[0], 0, b[1]), label }; };
  put('side+z', [-hl, hw], [hl, hw], '코트 옆선(+z)');
  put('side-z', [-hl, -hw], [hl, -hw], '코트 옆선(-z)');
  put('end+x', [hl, -hw], [hl, hw], '코트 끝선(+x)');
  put('end-x', [-hl, -hw], [-hl, hw], '코트 끝선(-x)');
  put('halfway', [0, -hw], [0, hw], '코트 하프라인');
  return L;
}

function courtLandmarks(hl, hw) {
  const L = { center: { p: v3(0, 0, 0), label: '코트 가운데' } };
  for (const [sz, z] of [['+z', hw], ['-z', -hw]]) {
    for (const [sx, x] of [['+x', hl], ['-x', -hl]]) L[`corner${sx}${sz}`] = { p: v3(x, 0, z), label: `코트 모서리(${sx}, ${sz})` };
    L[`half${sz}`] = { p: v3(0, 0, z), label: `하프라인 끝(${sz})` };
  }
  return L;
}

const BUILDERS = { proscenium, screen, pitch, diamond, court };

export function buildFocus(focusConfig) {
  const build = BUILDERS[focusConfig.type];
  if (!build) throw new Error(`알 수 없는 focus.type: ${focusConfig.type}`);
  return { type: focusConfig.type, ...build(focusConfig) };
}
