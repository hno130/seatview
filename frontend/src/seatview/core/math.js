// 좌표계: 미터 단위, Y축이 위쪽(three.js 기본과 같음).
// 2차원 평면 좌표 [x, z]는 바닥(위에서 내려다본 평면)을 뜻한다.

export const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const add = (a, b) => v3(a.x + b.x, a.y + b.y, a.z + b.z);
export const sub = (a, b) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export const scale = (a, s) => v3(a.x * s, a.y * s, a.z * s);
export const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a, b) =>
  v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const len = (a) => Math.hypot(a.x, a.y, a.z);
export const dist = (a, b) => len(sub(a, b));
export const norm = (a) => {
  const l = len(a);
  return l === 0 ? v3() : scale(a, 1 / l);
};

export const UP = v3(0, 1, 0);
export const DEG = Math.PI / 180;
export const toRad = (d) => d * DEG;
export const toDeg = (r) => r / DEG;
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const round = (v, digits = 3) => {
  const p = 10 ** digits;
  return Math.round(v * p) / p;
};

// 평면(xz) 벡터 도우미
export const flat = (a) => v3(a.x, 0, a.z);
export const flatNorm = (a) => norm(flat(a));
export const fromXZ = ([x, z], y = 0) => v3(x, y, z);

/**
 * 바라보는 방향(수평 단위벡터)에 대한 오른쪽 방향.
 * 정면이 -z이면 오른쪽은 +x (three.js 카메라 기본과 같은 규칙).
 */
export const rightOf = (facing) => v3(-facing.z, 0, facing.x);

/**
 * three.js의 rotation.y 와 같은 규칙으로 벡터를 Y축 기준 회전한다.
 * x' = x·cos + z·sin,  z' = −x·sin + z·cos
 */
export const rotateY = (p, ang) => {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return v3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
};

/** 박스의 로컬 +x축이 수평 방향 u를 향하게 하는 rotation.y 값 */
export const rotYForAxis = (u) => Math.atan2(-u.z, u.x);

/** 수평면에서 두 방향 사이의 부호 있는 각도(도). 양수 = 오른쪽으로 돌아감 */
export const signedYawDeg = (fromDir, toDir) => {
  const f = flatNorm(fromDir);
  const t = flatNorm(toDir);
  const r = rightOf(f);
  return toDeg(Math.atan2(dot(t, r), dot(t, f)));
};

/** 점 p(xz)에서 선분 ab(xz)까지 가장 가까운 점 */
export const closestOnSegment = (p, a, b) => {
  const ab = sub(b, a);
  const l2 = dot(flat(ab), flat(ab));
  if (l2 === 0) return a;
  const t = clamp(dot(flat(sub(p, a)), flat(ab)) / l2, 0, 1);
  return add(a, scale(ab, t));
};

/**
 * 선분(from→to)이 회전된 박스를 지나는지 검사한다.
 * box: { center, size, rotY }. 시작점·끝점 근처(eps)는 무시한다.
 */
export function segmentHitsBox(from, to, box, eps = 1e-3) {
  const local0 = rotateY(sub(from, box.center), -(box.rotY || 0));
  const local1 = rotateY(sub(to, box.center), -(box.rotY || 0));
  const d = sub(local1, local0);
  const half = scale(box.size, 0.5);
  let tmin = eps;
  let tmax = 1 - eps;
  for (const axis of ['x', 'y', 'z']) {
    const o = local0[axis];
    const dir = d[axis];
    const h = half[axis];
    if (Math.abs(dir) < 1e-12) {
      if (o < -h || o > h) return false;
    } else {
      let t1 = (-h - o) / dir;
      let t2 = (h - o) / dir;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return false;
    }
  }
  return true;
}

/** 점이 박스 안에 있는지 */
export function pointInBox(p, box) {
  const l = rotateY(sub(p, box.center), -(box.rotY || 0));
  return (
    Math.abs(l.x) <= box.size.x / 2 &&
    Math.abs(l.y) <= box.size.y / 2 &&
    Math.abs(l.z) <= box.size.z / 2
  );
}

/** 얕은 병합: 객체는 재귀 병합, 배열과 값은 덮어쓴다 */
export function deepMerge(base, over) {
  if (over === undefined) return base;
  if (base === null || typeof base !== 'object' || Array.isArray(base)) return over;
  if (over === null || typeof over !== 'object' || Array.isArray(over)) return over;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = deepMerge(base[k], v);
  return out;
}
