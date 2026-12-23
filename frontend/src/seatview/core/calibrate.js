// 사진 역산(보정): 실제 시야 사진에 맞춰 장소 값을 조절하고, 바뀐 값을 설정 파일 형태로 돌려준다.
// 조절 대상은 "무대(스크린)" 값과 "사진을 찍은 좌석이 속한 블록" 값이다.

import { generateVenue, DEFAULT_SETTINGS } from './generate.js';
import { toRad } from './math.js';

const clone = (o) => JSON.parse(JSON.stringify(o));

/** 설정에서 블록을 찾는다(레이아웃이 더한 블록 포함). 위치 정보를 같이 돌려준다 */
function findBlock(cfg, layoutName, blockId) {
  const i = cfg.blocks.findIndex((b) => b.id === blockId);
  if (i >= 0) return { block: cfg.blocks[i], path: `blocks[id=${blockId}]` };
  const add = cfg.layouts?.[layoutName]?.addBlocks || [];
  const j = add.findIndex((b) => b.id === blockId);
  if (j >= 0) return { block: add[j], path: `layouts.${layoutName}.addBlocks[id=${blockId}]` };
  return null;
}

/** 무대(스크린) 쪽 값이 설정 어디에 있는지 */
function focusTarget(cfg, layoutName) {
  const f = cfg.focus;
  if (f.type === 'proscenium') return { obj: () => f, keys: { height: ['stage', 'height'], width: ['opening', 'width'], openH: ['opening', 'height'] }, base: 'focus' };
  if (f.type === 'screen') return { obj: () => f, keys: { height: ['screen', 'bottom'], width: ['screen', 'width'], openH: ['screen', 'height'] }, base: 'focus' };
  if (f.type === 'court') {
    const ls = cfg.layouts?.[layoutName]?.focus?.stage;
    if (ls) return { obj: () => cfg.layouts[layoutName].focus, keys: { height: ['stage', 'height'], width: ['stage', 'width'] }, base: `layouts.${layoutName}.focus` };
  }
  if (f.type === 'diamond') return { obj: () => f, keys: { height: ['fence', 'height'] }, base: 'focus' };
  return null;
}

const getIn = (o, keys) => keys.reduce((a, k) => (a == null ? a : a[k]), o);
const setIn = (o, keys, v) => { let a = o; for (const k of keys.slice(0, -1)) { a[k] ??= {}; a = a[k]; } a[keys[keys.length - 1]] = v; };

/**
 * 조절할 수 있는 값 목록. 기본값(0 또는 1)일 때 원래 설정과 같다.
 * kind: 'abs'(절대값) | 'delta'(더하기) | 'scale'(곱하기)
 */
export function calibrationParams(config, layoutName, blockId) {
  const cfg = clone(config);
  const params = [];
  const ft = focusTarget(cfg, layoutName);
  const type = cfg.focus.type;
  if (ft) {
    const lbl = {
      proscenium: { height: '무대 높이', width: '프로시니엄 폭', openH: '프로시니엄 높이' },
      screen: { height: '스크린 하단 높이', width: '스크린 폭', openH: '스크린 높이' },
      court: { height: '무대 높이', width: '무대 폭' },
      diamond: { height: '외야 펜스 높이' },
    }[type];
    for (const key of Object.keys(ft.keys)) {
      const v = getIn(ft.obj(), ft.keys[key]);
      if (typeof v !== 'number') continue;
      const span = key === 'height' ? 0.6 : Math.max(2, v * 0.15);
      params.push({ key: `focus.${key}`, label: lbl[key], kind: 'abs', unit: 'm', value: v, min: Math.max(0, +(v - span).toFixed(2)), max: +(v + span).toFixed(2), step: 0.01 });
    }
  }
  const found = blockId ? findBlock(cfg, layoutName, blockId) : null;
  if (found) {
    params.push({ key: 'block.shift', label: '이 구역 첫 열 위치(무대에서 멀어지면 +)', kind: 'delta', unit: 'm', value: 0, min: -3, max: 3, step: 0.05 });
    params.push({ key: 'block.base', label: '이 구역 바닥 높이 이동', kind: 'delta', unit: 'm', value: 0, min: -1.5, max: 1.5, step: 0.01 });
    const r = found.block.rows;
    if (r.rakeDeg !== undefined || r.rise !== undefined || Array.isArray(r.rises)) {
      params.push({ key: 'block.rise', label: '이 구역 단 높이 배율', kind: 'scale', unit: '×', value: 1, min: 0.5, max: 1.6, step: 0.01 });
    }
    params.push({ key: 'block.depth', label: '이 구역 열 간격', kind: 'abs', unit: 'm', value: r.depth ?? cfg.settings?.rowDepth ?? DEFAULT_SETTINGS.rowDepth, min: 0.7, max: 1.4, step: 0.01 });
  }
  const eye = cfg.settings?.eyeHeight ?? DEFAULT_SETTINGS.eyeHeight;
  params.push({ key: 'eyeHeight', label: '앉은 눈높이', kind: 'abs', unit: 'm', value: eye, min: 0.95, max: 1.4, step: 0.01 });
  return params;
}

/**
 * 값을 적용한 새 설정과, 바뀐 값 목록을 돌려준다.
 * @param values { [param.key]: number } — 빠진 키는 기본값
 * @param target 블록을 '무대에서 멀어지는 쪽'으로 옮길 때 쓰는 기준점({x, z}). 없으면 원래 설정으로 계산
 */
export function applyCalibration(config, layoutName, blockId, values = {}, target) {
  const cfg = clone(config);
  const changes = [];
  const note = (path, from, to) => { if (from !== to) changes.push({ path, from, to }); };
  const r3 = (v) => Math.round(v * 1000) / 1000;

  const ft = focusTarget(cfg, layoutName);
  if (ft) {
    for (const key of Object.keys(ft.keys)) {
      const v = values[`focus.${key}`];
      if (v === undefined) continue;
      const before = getIn(ft.obj(), ft.keys[key]);
      setIn(ft.obj(), ft.keys[key], r3(v));
      note(`${ft.base}.${ft.keys[key].join('.')}`, before, r3(v));
    }
  }
  if (values.eyeHeight !== undefined) {
    const before = cfg.settings?.eyeHeight ?? DEFAULT_SETTINGS.eyeHeight;
    const after = r3(values.eyeHeight);
    if (after !== before) { cfg.settings ??= {}; cfg.settings.eyeHeight = after; note('settings.eyeHeight', before, after); }
  }

  const found = blockId ? findBlock(cfg, layoutName, blockId) : null;
  if (found) {
    const b = found.block;
    const P = found.path;
    const shift = values['block.shift'] ?? 0;
    if (shift) {
      if (b.baseline.type === 'arc') {
        const before = b.baseline.radius;
        b.baseline.radius = r3(before + shift);
        note(`${P}.baseline.radius`, before, b.baseline.radius);
      } else {
        const t = target ?? generateVenue(config, { layout: layoutName ?? undefined }).focus.target;
        const [fx, fz] = b.baseline.from;
        const [tx, tz] = b.baseline.to;
        let nx = -(tz - fz), nz = tx - fx;
        const len = Math.hypot(nx, nz) || 1; nx /= len; nz /= len;
        const mx = (fx + tx) / 2, mz = (fz + tz) / 2;
        if (nx * (mx - t.x) + nz * (mz - t.z) < 0) { nx = -nx; nz = -nz; }
        const beforeF = [...b.baseline.from], beforeT = [...b.baseline.to];
        b.baseline.from = [r3(fx + nx * shift), r3(fz + nz * shift)];
        b.baseline.to = [r3(tx + nx * shift), r3(tz + nz * shift)];
        note(`${P}.baseline.from`, JSON.stringify(beforeF), JSON.stringify(b.baseline.from));
        note(`${P}.baseline.to`, JSON.stringify(beforeT), JSON.stringify(b.baseline.to));
      }
    }
    const base = values['block.base'] ?? 0;
    if (base) {
      const before = b.baseHeight ?? 0;
      b.baseHeight = r3(before + base);
      note(`${P}.baseHeight`, before, b.baseHeight);
    }
    const k = values['block.rise'] ?? 1;
    if (k !== 1) {
      const r = b.rows;
      if (Array.isArray(r.rises)) { const before = JSON.stringify(r.rises); r.rises = r.rises.map((x) => r3(x * k)); note(`${P}.rows.rises`, before, JSON.stringify(r.rises)); }
      else if (r.rakeDeg !== undefined) { const before = r.rakeDeg; r.rakeDeg = r3(Math.atan(Math.tan(toRad(before)) * k) / toRad(1)); note(`${P}.rows.rakeDeg`, before, r.rakeDeg); }
      else if (r.rise !== undefined) { const before = r.rise; r.rise = r3(before * k); note(`${P}.rows.rise`, before, r.rise); }
    }
    if (values['block.depth'] !== undefined) {
      const before = b.rows.depth ?? cfg.settings?.rowDepth ?? DEFAULT_SETTINGS.rowDepth;
      const after = r3(values['block.depth']);
      if (after !== before) { b.rows.depth = after; note(`${P}.rows.depth`, before, after); }
    }
  }
  return { config: cfg, changes };
}

/** 바뀐 값 목록을 사람이 읽을 수 있는 줄로 */
export function formatChanges(changes) {
  if (!changes.length) return '바뀐 값이 없어요.';
  return changes.map((c) => `${c.path}: ${c.from} → ${c.to}`).join('\n');
}

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const show = (v) => (v === undefined ? '(없음)' : typeof v === 'object' ? JSON.stringify(v) : v);

/**
 * 두 설정의 차이를 경로 목록으로. id가 있는 배열(blocks, addBlocks)은 [id=…]로 짚는다.
 * 보정을 여러 구역에 걸쳐 했을 때 원래 설정 대비 바뀐 값을 한 번에 보여 주는 데 쓴다.
 */
export function diffConfig(a, b, path = '') {
  const out = [];
  const byId = (arr) => Array.isArray(arr) && arr.length > 0 && arr.every((x) => isObj(x) && typeof x.id === 'string');
  if (byId(a) && byId(b)) {
    const ids = [...new Set([...a.map((x) => x.id), ...b.map((x) => x.id)])];
    for (const id of ids) {
      const x = a.find((o) => o.id === id), y = b.find((o) => o.id === id);
      const p = `${path}[id=${id}]`;
      if (!x || !y) out.push({ path: p, from: x ? '(있음)' : '(없음)', to: y ? '(있음)' : '(없음)' });
      else out.push(...diffConfig(x, y, p));
    }
    return out;
  }
  if (isObj(a) && isObj(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) out.push(...diffConfig(a[k], b[k], path ? `${path}.${k}` : k));
    return out;
  }
  if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ path, from: show(a), to: show(b) });
  return out;
}
