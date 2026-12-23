// 설정 파일 하나 → 3D 장면 데이터 + 좌석별 눈 위치.
// three.js를 쓰지 않는 순수 JS라 Node 테스트, 백엔드 시드 스크립트, 브라우저 어디서나 쓸 수 있다.

import { validateConfig } from './validate.js';
import { buildFocus } from './focus.js';
import { expandBlock } from './blocks.js';
import { v3, deepMerge, toRad, sub, add, scale, dot, rightOf, rotYForAxis, flatNorm } from './math.js';

export const DEFAULT_SETTINGS = {
  eyeHeight: 1.15, // 앉은 눈높이(바닥 기준, m). 가정값이라 화면에 근거로 표시할 것
  eyeSetback: 0.6, // 열 앞 가장자리에서 눈까지 거리 = 열 깊이 × 이 값
  fov: 45, // 비교 화면의 수직 화각(도). 두 화면이 같은 값을 쓴다
  seatWidth: 0.52,
  rowDepth: 0.9,
  codePad: { row: 2, seat: 2 }, // 좌석 코드의 자릿수. 한 번 정하면 바꾸지 말 것
};

/**
 * 레이아웃(공연마다 달라지는 무대 배치)을 적용한 설정을 돌려준다.
 * layouts.<이름>: { label, focus: {...덮어쓸 값}, addBlocks: [...], removeBlocks: [블록 id], featuredSeats }
 */
export function resolveLayout(config, layoutName) {
  const name = layoutName ?? config.defaultLayout ?? null;
  if (!name) return { config, layout: null };
  const layout = config.layouts?.[name];
  if (!layout) throw new Error(`레이아웃 '${name}'이 설정에 없어요. 있는 것: ${Object.keys(config.layouts || {}).join(', ') || '없음'}`);
  const remove = new Set(layout.removeBlocks || []);
  const added = (layout.addBlocks || []).map((b) => ({ ...b, fromLayout: true }));
  const blocks = config.blocks.filter((b) => !remove.has(b.id)).concat(added);
  return {
    config: {
      ...config,
      focus: deepMerge(config.focus, layout.focus || {}),
      blocks,
      featuredSeats: layout.featuredSeats ?? config.featuredSeats,
    },
    layout: { name, label: layout.label ?? name, removedBlocks: [...remove] },
  };
}

/**
 * 공연장 객석을 둘러싼 벽·천장. 안쪽에서만 보이는 한 면짜리 판이라 밖에서 내려다볼 때는 가리지 않는다.
 * 치수를 모르면 좌석 범위에서 어림한다(가정값): 옆벽은 가장 바깥 좌석에서 1.5m, 뒷벽은 맨 뒷열에서 1.5m,
 * 천장은 프로시니엄 벽 꼭대기와 가장 높은 눈높이 + 2.5m 중 높은 쪽.
 * 설정으로 정하려면 focus.hall: { width, rearZ, height }, 빼려면 focus.hall: false.
 */
function hallShell(focusCfg, focus, seats) {
  if (focusCfg.type !== 'proscenium' || focusCfg.hall === false || !focus.hallAnchor || !seats.length) return [];
  const hall = focusCfg.hall || {};
  const a = focus.hallAnchor;
  let seatHalf = 0, seatRear = -Infinity, eyeTop = 0;
  for (const s of seats) {
    seatHalf = Math.max(seatHalf, Math.abs(s.position.x));
    seatRear = Math.max(seatRear, s.position.z);
    eyeTop = Math.max(eyeTop, s.eye.y);
  }
  const hw = hall.width ? hall.width / 2 : seatHalf + 1.5;
  const zr = hall.rearZ ?? seatRear + 1.5;
  const H = hall.height ?? Math.max(a.top, eyeTop + 2.5);
  const z0 = a.z;
  const y0 = -0.05;
  const fw = Math.max(hw, a.halfWidth);
  const panel = (points, normal, material) => ({ kind: 'panel', points, normal, material, layer: 9 });
  const out = [
    panel([v3(-hw, y0, z0), v3(-hw, y0, zr), v3(-hw, H, zr), v3(-hw, H, z0)], v3(1, 0, 0), 'hallwall'),
    panel([v3(hw, y0, z0), v3(hw, y0, zr), v3(hw, H, zr), v3(hw, H, z0)], v3(-1, 0, 0), 'hallwall'),
    panel([v3(-hw, y0, zr), v3(hw, y0, zr), v3(hw, H, zr), v3(-hw, H, zr)], v3(0, 0, -1), 'hallwall'),
    panel([v3(-hw, H, z0), v3(hw, H, z0), v3(hw, H, zr), v3(-hw, H, zr)], v3(0, -1, 0), 'ceiling'),
    // 바닥은 무대 옆·뒤(무대 상자 안)까지 어둡게 깐다
    { ...panel([v3(-fw, -0.045, a.backZ), v3(fw, -0.045, a.backZ), v3(fw, -0.045, zr), v3(-fw, -0.045, zr)], v3(0, 1, 0), 'hallfloor'), layer: 0 },
  ];
  // 프로시니엄 벽이 객석 벽·천장까지 닿지 않으면 그 사이를 메운다
  if (H > a.top + 0.01) out.push(panel([v3(-hw, a.top, z0), v3(hw, a.top, z0), v3(hw, H, z0), v3(-hw, H, z0)], v3(0, 0, 1), 'wall'));
  if (hw > a.halfWidth + 0.01) {
    for (const sx of [-1, 1]) {
      out.push(panel([v3(sx * a.halfWidth, y0, z0), v3(sx * hw, y0, z0), v3(sx * hw, a.top, z0), v3(sx * a.halfWidth, a.top, z0)], v3(0, 0, 1), 'wall'));
    }
  }
  return out;
}

/**
 * officialSeats: 공식 3D 등에서 잰 좌석 위치로 생성된 좌석을 바꾼다.
 * positions: { 좌석코드: [x, 바닥 높이, z, 바라보는 방향 x, 바라보는 방향 z] }
 * 바꾸는 것: 위치·눈 위치·방향, 같은 블록 앞 열과의 관계(prevRowEyeY, rowDepth), 화면용 의자 상자.
 * 바닥 높이가 블록의 단과 5cm 넘게 다르면 의자 밑에 단을 하나 더 깐다(간단한 화면에서 의자가 뜨지 않게).
 */
function applyOfficialSeats(official, seats, seatBoxes, seatBacks, treads) {
  const pos = official?.positions;
  if (!pos) return 0;
  let n = 0;
  seats.forEach((s, i) => {
    const o = pos[s.seatCode];
    if (!o) return;
    const [x, fy, z, fx, fz] = o;
    const oldPos = s.position, oldFacing = s.facing, oldRight = rightOf(oldFacing);
    const eyeH = s.eye.y - s.position.y;
    const facing = flatNorm(v3(fx, 0, fz));
    const right = rightOf(facing);
    const blockFloor = oldPos.y;
    s.position = v3(x, fy, z);
    s.eye = v3(x, fy + eyeH, z);
    s.facing = facing;
    s.source = 'official';
    // 의자 상자: 예전 좌석 기준의 상대 위치를 새 좌석 기준으로 옮긴다
    for (const list of [seatBoxes, seatBacks]) {
      const b = list[i];
      if (!b) continue;
      const d = sub(b.center, oldPos);
      const lx = dot(d, oldRight), lz = dot(d, oldFacing), ly = b.center.y - oldPos.y;
      list[i] = { ...b, center: add(add(add(s.position, scale(right, lx)), scale(facing, lz)), v3(0, ly, 0)), rotY: rotYForAxis(right) };
    }
    if (Math.abs(fy - blockFloor) > 0.05 && fy > 0.05) {
      const depth = s.rowDepth || 0.95;
      const c = add(s.position, scale(facing, depth * 0.1));
      const w = (seatBoxes[i]?.size.x ?? 0.45) / 0.86 + 0.02;
      treads.push({ kind: 'box', center: v3(c.x, fy / 2, c.z), size: v3(w, fy, depth), rotY: rotYForAxis(right), material: 'riser', layer: 10 });
    }
    n++;
  });
  if (!n) return 0;
  // 앞 열과의 관계를 새 위치로 다시 계산한다(C값·앞사람 여유에 쓰임)
  const rows = new Map();
  for (const s of seats) {
    const k = `${s.blockId}|${s.rowIndex}`;
    if (!rows.has(k)) rows.set(k, []);
    rows.get(k).push(s);
  }
  const median = (a) => { const b = a.slice().sort((p, q) => p - q); return b[b.length >> 1]; };
  for (const s of seats) {
    if (s.rowIndex === 0) continue;
    const prev = rows.get(`${s.blockId}|${s.rowIndex - 1}`);
    if (!prev?.length) continue;
    s.prevRowEyeY = median(prev.map((p) => p.eye.y));
    let best = null, bd = Infinity;
    for (const p of prev) { const d = Math.hypot(p.position.x - s.position.x, p.position.z - s.position.z); if (d < bd) { bd = d; best = p; } }
    const depth = Math.abs(dot(sub(s.position, best.position), s.facing));
    if (depth > 0.3) s.rowDepth = depth;
  }
  return n;
}

export function generateVenue(config, options = {}) {
  const { config: cfg, layout } = resolveLayout(config, options.layout);
  validateConfig(cfg);
  const settings = deepMerge(DEFAULT_SETTINGS, cfg.settings || {});
  const focus = buildFocus(cfg.focus);
  const indoorFront = cfg.focus.type === 'proscenium' || cfg.focus.type === 'screen';
  if (settings.aislePad === undefined) settings.aislePad = indoorFront ? 0.5 : 0;
  // 좌석 코드는 공연(레이아웃)이 바뀌어도 같아야 한다. 그래서 공연장 고정 블록은
  // 레이아웃 적용 전의 기준점으로 펼치고, 레이아웃이 더한 블록(플로어석 등)만 그 공연의 무대를 기준으로 펼친다.
  const baseTarget = layout ? buildFocus(config.focus).target : focus.target;

  const expanded = cfg.blocks.map((b) =>
    expandBlock(b, { target: b.fromLayout ? focus.target : baseTarget, settings }));
  const seats = expanded.flatMap((e) => e.seats);

  const seatIndex = new Map();
  const dupes = new Set();
  for (const s of seats) {
    if (seatIndex.has(s.seatCode)) dupes.add(s.seatCode);
    seatIndex.set(s.seatCode, s);
  }
  if (dupes.size) {
    throw new Error(`좌석 코드가 겹쳐요: ${[...dupes].slice(0, 5).join(', ')} … 블록의 floor·section·numberStart를 확인하세요.`);
  }

  const seatBoxes = expanded.flatMap((e) => e.seatBoxes);
  const seatBacks = expanded.flatMap((e) => e.seatBacks);
  const treads = expanded.flatMap((e) => e.treads);
  // options.officialSeats === false 이면 도면·설정 값만으로 만든다(사진 보정 화면처럼 블록 값을 직접 바꿔 볼 때)
  const officialCount = options.officialSeats === false ? 0 : applyOfficialSeats(config.officialSeats, seats, seatBoxes, seatBacks, treads);

  const extra = (cfg.extraOccluders || []).map((o, i) => ({
    kind: 'box', center: v3(...o.center), size: v3(...o.size), rotY: toRad(o.rotYDeg || 0),
    material: o.material || 'obstacle', layer: 10, source: o.label || `장애물 ${i + 1}`,
  }));
  const occluders = [...focus.occluders, ...expanded.flatMap((e) => e.occluders), ...extra];

  // 평면 범위(좌석 + 대상 윤곽)
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const grow = (x, z) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); };
  for (const s of seats) grow(s.position.x, s.position.z);
  for (const sh of focus.mapShapes) for (const [x, z] of sh.points) grow(x, z);
  let maxY = 0;
  for (const s of seats) maxY = Math.max(maxY, s.eye.y);

  const pad = 2;
  const size = Math.max(maxX - minX, maxZ - minZ) + pad * 2;
  const mapFrame = { originX: minX - pad, originZ: minZ - pad, size, width: (maxX - minX + pad * 2) / size, height: (maxZ - minZ + pad * 2) / size };
  const toMap = (x, z) => ({ x: (x - mapFrame.originX) / size, y: (z - mapFrame.originZ) / size });
  for (const s of seats) s.map = toMap(s.position.x, s.position.z);

  const ground = {
    kind: 'box', material: 'floor', layer: -1, rotY: 0, // 모든 바닥 형상보다 아래
    center: v3((minX + maxX) / 2, -0.06, (minZ + maxZ) / 2),
    size: v3(maxX - minX + 12, 0.02, maxZ - minZ + 12),
  };

  const shell = hallShell(cfg.focus, focus, seats);

  const warnings = [];
  const featuredSeats = (cfg.featuredSeats || []).filter((c) => {
    if (seatIndex.has(c)) return true;
    warnings.push(`featuredSeats의 '${c}' 좌석이 생성된 좌석에 없어요.`);
    return false;
  });
  if (!cfg.dimensionsVerified) warnings.push('치수가 아직 도면으로 검증되지 않았어요(dimensionsVerified: false).');

  return {
    schemaVersion: 1,
    id: cfg.id,
    name: cfg.name,
    type: cfg.type,
    layout,
    layouts: Object.entries(config.layouts || {}).map(([name, l]) => ({ name, label: l.label ?? name })),
    evidence: cfg.evidence || { grade: 'C', sources: [], assumptions: [] },
    dimensionsVerified: !!cfg.dimensionsVerified,
    settings,
    focus,
    seats,
    seatIndex,
    getSeat: (code) => seatIndex.get(code),
    primitives: [ground, ...shell, ...focus.primitives, ...expanded.flatMap((e) => e.primitives), ...extra],
    instances: {
      treads,
      seats: seatBoxes,
      seatBacks, // 등받이. seats와 같은 순서
    },
    officialSeatCount: officialCount, // 공식 3D 위치로 바꾼 좌석 수
    occluders,
    featuredSeats,
    warnings,
    bounds: { minX, maxX, minZ, maxZ, maxY },
    mapFrame,
    toMap,
  };
}
