// 사람 형상(관객·출연자). 캡슐·공 대신 어깨선·목·턱·귀·머리 모양이 있는 몸을 코드로 빚는다.
// THREE를 인자로 받는다(three를 직접 import하지 않는다). 치수 단위는 m, 키 170cm 어른 기준.
// 몸의 좌표: +y 위, −z 얼굴이 향하는 쪽, +x 그 사람의 오른쪽.

/** 결정적 난수(같은 좌석은 늘 같은 사람) */
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
}

export const SKIN = ['#f0c8a6', '#e6b58f', '#d9a57c', '#c48d66', '#a8714f', '#8a5a3c'];
export const HAIR = ['#15110e', '#1d1713', '#2a1f18', '#3b2a1e', '#4a3a2c', '#5c4632', '#77695d', '#9a938b'];
export const CLOTH = ['#2d3440', '#3d3a36', '#5b2c2c', '#2f4a3c', '#6d6a63', '#1f2a44', '#8a6b4a', '#47395a', '#bfb7a8', '#24272b', '#7d8794', '#a34a3a', '#d6cfc2', '#31403f'];

// ---------- 형상 도우미 ----------
/** 크기·회전·위치를 차례로 적용한다 */
function tf(g, { s, r, p } = {}) {
  if (s) g.scale(s[0], s[1], s[2]);
  if (r) { if (r[0]) g.rotateX(r[0]); if (r[1]) g.rotateY(r[1]); if (r[2]) g.rotateZ(r[2]); }
  if (p) g.translate(p[0], p[1], p[2]);
  return g;
}
/** 여러 형상을 하나로 합친다(position·normal·uv만. 인스턴스로 그릴 때 그리기 횟수를 줄인다) */
function merge(THREE, parts) {
  const list = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const n = list.reduce((a, g) => a + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let o = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}
/** [반지름, 높이] 목록을 y축으로 돌린 회전체 */
function lathe(THREE, profile, segments = 16) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 머리 반지름(가로 15.5cm, 세로 21.5cm, 앞뒤 19.4cm)
const HEAD = [0.0775, 0.1075, 0.097];

/** 반지름 1인 공을 머리뼈 모양으로 다듬는다: 턱으로 갈수록 좁아지고, 얼굴은 조금 납작하고, 뒷목은 들어간다 */
function skullUnit(THREE, wSeg, hSeg) {
  const g = new THREE.SphereGeometry(1, wSeg, hSeg);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y < 0) {
      const t = -y;
      x *= 1 - 0.3 * t * t;
      z *= z < 0 ? 1 - 0.16 * t : 1 - 0.38 * t * t;
    }
    if (z < 0) z *= 0.93;
    p.setXYZ(i, x, y, z);
  }
  return g;
}
/** 머리 + 귀 + 코 + 목(피부). 원점 = 머리 중심 */
function headGeometry(THREE, { wSeg = 14, hSeg = 10, neck = true } = {}) {
  const skull = tf(skullUnit(THREE, wSeg, hSeg), { s: HEAD });
  skull.computeVertexNormals();
  const parts = [skull];
  for (const side of [-1, 1]) parts.push(tf(new THREE.SphereGeometry(1, 6, 4), { s: [0.009, 0.027, 0.016], p: [side * 0.076, -0.01, 0.01] }));
  parts.push(tf(new THREE.SphereGeometry(1, 6, 4), { s: [0.011, 0.02, 0.017], p: [0, -0.014, -0.089] }));
  if (neck) parts.push(tf(new THREE.CylinderGeometry(0.044, 0.052, 0.15, 10, 1, true), { p: [0, -0.15, 0.018] }));
  return merge(THREE, parts);
}
/**
 * 머리카락. 머리뼈보다 조금 큰 껍질에서 이마·얼굴·귀 아래쪽은 머리 안으로 집어넣어 머리선(헤어라인)을 만든다.
 * style: 'short' | 'bob' | 'long' | 'bun' | 'tail'
 */
function hairGeometry(THREE, style, { wSeg = 14, hSeg = 10 } = {}) {
  const g = skullUnit(THREE, wSeg, hSeg);
  const p = g.attributes.position;
  const low = style === 'short' ? -0.3 : -0.55; // 뒤통수에서 머리카락이 내려오는 곳
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const line = low + (0.5 - low) * smooth(-0.35, 0.7, -z); // 앞으로 갈수록 머리선이 올라간다(이마)
    const k = y >= line ? 1.075 : 0.88;
    p.setXYZ(i, x * k, y * (y >= line ? 1.06 : 0.88), z * k);
  }
  tf(g, { s: HEAD });
  g.computeVertexNormals();
  const parts = [g];
  const blob = (s, pos, r) => tf(new THREE.SphereGeometry(1, 10, 7), { s, r, p: pos });
  if (style === 'bob') parts.push(blob([0.088, 0.085, 0.07], [0, -0.055, 0.04]));
  if (style === 'long') parts.push(blob([0.09, 0.17, 0.05], [0, -0.14, 0.066], [0.1, 0, 0]));
  if (style === 'bun') parts.push(blob([0.04, 0.036, 0.04], [0, 0.045, 0.108]));
  if (style === 'tail') parts.push(blob([0.028, 0.1, 0.03], [0, -0.07, 0.115], [0.22, 0, 0]));
  return merge(THREE, parts);
}
/** 앉은 사람의 윗몸(옷). 원점 = 목이 시작되는 곳(어깨선 가운데). 어깨가 내려가는 선과 위팔이 있다 */
function seatedTorsoGeometry(THREE) {
  const body = tf(lathe(THREE, [[0.001, -0.52], [0.17, -0.52], [0.178, -0.36], [0.19, -0.2], [0.188, -0.11], [0.172, -0.062], [0.132, -0.032], [0.088, -0.008], [0.058, 0.016], [0.048, 0.04]], 16), { s: [1, 1, 0.62] });
  const parts = [body];
  for (const side of [-1, 1]) {
    // 위팔: 어깨에서 조금 앞으로 내려와 팔걸이·무릎 쪽으로
    parts.push(tf(new THREE.CapsuleGeometry(0.052, 0.25, 2, 8), { r: [0.32, 0, side * 0.1], p: [side * 0.205, -0.2, -0.035] }));
  }
  return merge(THREE, parts);
}

// ---------- 관객 ----------
const STYLES = ['short', 'short', 'short', 'bob', 'long', 'long', 'bun', 'tail'];

/**
 * 앉은 관객. children[0] = 윗몸(옷), children[1] = 머리(피부), 그 뒤는 머리 모양별 머리카락.
 * 윗몸·머리의 인스턴스 번호는 items 순서와 같다.
 * @param items [{ rotY, shoulder: {x,y,z}(목이 시작되는 곳), head: {x,y,z}(머리 중심) }]
 * @param tex   { cloth, hair } 결 텍스처 묶음(없어도 됨)
 */
export function seatedPeople(THREE, items, { tex = {}, castShadow = false } = {}) {
  const n = items.length;
  const group = new THREE.Group();
  if (!n) return group;
  const clothMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, normalMap: tex.cloth?.normal ?? null, normalScale: new THREE.Vector2(0.5, 0.5) });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.58, metalness: 0 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, normalMap: tex.hair?.normal ?? null, normalScale: new THREE.Vector2(0.8, 0.8), roughnessMap: tex.hair?.roughness ?? null });
  const torso = new THREE.InstancedMesh(seatedTorsoGeometry(THREE), clothMat, n);
  const head = new THREE.InstancedMesh(headGeometry(THREE), skinMat, n);
  torso.name = 'torso';
  head.name = 'head';

  // 사람마다 머리 모양·색·몸집을 정한다(좌석 순서로 정해지므로 다시 그려도 같다)
  const people = items.map((it, i) => {
    const r = rng(i * 7919 + 13);
    return { size: 0.94 + r() * 0.12, cloth: CLOTH[Math.floor(r() * CLOTH.length)], skin: SKIN[Math.floor(r() * SKIN.length)], hair: HAIR[Math.floor(r() * HAIR.length)], style: STYLES[Math.floor(r() * STYLES.length)], tilt: [(r() - 0.5) * 0.14, (r() - 0.5) * 0.36, (r() - 0.5) * 0.1], lean: (r() - 0.5) * 0.08 };
  });
  const byStyle = {};
  people.forEach((p, i) => (byStyle[p.style] ??= []).push(i));
  const hairs = Object.entries(byStyle).map(([style, list]) => {
    const mesh = new THREE.InstancedMesh(hairGeometry(THREE, style), hairMat, list.length);
    mesh.name = `hair:${style}`;
    mesh.userData.items = list;
    return mesh;
  });

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const col = new THREE.Color();
  const headMatrix = [];
  items.forEach((it, i) => {
    const who = people[i];
    // 윗몸: 어깨 높이는 그대로 두고 몸집(너비)만 사람마다 조금 다르다
    e.set(who.lean, it.rotY, 0); q.setFromEuler(e);
    torso.setMatrixAt(i, m.compose(p.set(it.shoulder.x, it.shoulder.y, it.shoulder.z), q, sc.set(who.size, 1, who.size)));
    torso.setColorAt(i, col.set(who.cloth));
    // 머리: 조금씩 다른 쪽을 본다
    e.set(who.tilt[0], it.rotY + who.tilt[1], who.tilt[2]); q.setFromEuler(e);
    headMatrix[i] = new THREE.Matrix4().compose(p.set(it.head.x, it.head.y, it.head.z), q, sc.set(1, 1, 1));
    head.setMatrixAt(i, headMatrix[i]);
    head.setColorAt(i, col.set(who.skin));
  });
  for (const mesh of hairs) mesh.userData.items.forEach((i, k) => { mesh.setMatrixAt(k, headMatrix[i]); mesh.setColorAt(k, col.set(people[i].hair)); });
  for (const mesh of [torso, head, ...hairs]) {
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false; // 인스턴스가 객석 전체에 퍼져 있다
    group.add(mesh);
  }
  return group;
}

// ---------- 출연자(서 있는 사람) ----------
const OUTFITS = [
  { kind: 'suit', top: '#1d2433', bottom: '#1a1f2b', shirt: '#e9e4d8', shoes: '#0d0d0f', hair: 'short', pose: 'open' },
  { kind: 'dress', top: '#8e1b2c', bottom: '#8e1b2c', shoes: '#2a1012', hair: 'long', pose: 'sing' },
  { kind: 'casual', top: '#d8d2c4', bottom: '#33402f', shoes: '#2b2118', hair: 'short', pose: 'rest' },
  { kind: 'dress', top: '#274a6b', bottom: '#274a6b', shoes: '#101820', hair: 'bun', pose: 'open' },
  { kind: 'casual', top: '#c48a3a', bottom: '#2b2b2b', shoes: '#15120f', hair: 'tail', pose: 'rest' },
];
// 팔 자세: [어깨 앞뒤(+ 앞으로), 어깨 벌림, 팔꿈치 굽힘] 왼팔·오른팔
const POSES = {
  rest: { l: [0.05, 0.1, 0.15], r: [0.08, 0.1, 0.2] },
  open: { l: [0.35, 0.5, 0.5], r: [0.1, 0.14, 0.25] },
  sing: { l: [0.9, 0.25, 1.3], r: [0.3, 0.6, 0.6] },
};

/** 서 있는 사람 한 명. 원점 = 발바닥 가운데, 얼굴은 +z(객석 쪽). 키 1.7m 기준으로 만들고 k배 한다 */
function standingFigure(THREE, { outfit, skin, hair, k = 1, tex = {} }) {
  const g = new THREE.Group();
  const mat = (color, rough, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });
  const cloth = (color) => mat(color, 0.85, { normalMap: tex.cloth?.normal ?? null, normalScale: new THREE.Vector2(0.4, 0.4) });
  const skinMat = mat(skin, 0.55);
  const topMat = cloth(outfit.top), bottomMat = cloth(outfit.bottom), shoeMat = mat(outfit.shoes, 0.45);
  const add = (geometry, material, parent = g) => { const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  const dress = outfit.kind === 'dress';

  // 다리(종아리 → 무릎 → 허벅지)와 신발. 치마를 입으면 다리는 피부색
  const legProfile = [[0.001, 0.05], [0.04, 0.06], [0.043, 0.16], [0.056, 0.32], [0.05, 0.46], [0.058, 0.56], [0.078, 0.76], [0.084, 0.88], [0.001, 0.9]];
  for (const side of [-1, 1]) {
    const leg = add(lathe(THREE, legProfile, 12), dress ? skinMat : bottomMat);
    leg.position.set(side * 0.092, 0, 0);
    leg.rotation.z = side * -0.025;
    add(tf(new THREE.SphereGeometry(1, 12, 8), { s: [0.048, 0.036, 0.125], p: [side * 0.095, 0.036, 0.04] }), shoeMat).rotation.y = side * 0.14;
  }
  // 골반 + 윗몸(허리가 들어가고 어깨에서 목으로 이어진다)
  const torso = dress
    ? [[0.001, 0.84], [0.15, 0.86], [0.158, 0.95], [0.125, 1.07], [0.15, 1.25], [0.158, 1.36], [0.14, 1.405], [0.095, 1.43], [0.055, 1.45]]
    : [[0.001, 0.82], [0.155, 0.84], [0.16, 0.95], [0.148, 1.07], [0.172, 1.25], [0.176, 1.36], [0.155, 1.41], [0.1, 1.435], [0.058, 1.455]];
  add(tf(lathe(THREE, torso, 20), { s: [1, 1, 0.6] }), topMat);
  if (dress) {
    // 치마: 허리에서 종아리까지 퍼진다. 주름은 반지름을 물결치게 해서 만든다
    const skirt = lathe(THREE, [[0.126, 1.07], [0.17, 0.95], [0.2, 0.75], [0.25, 0.5], [0.3, 0.3]], 40);
    const sp = skirt.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i);
      const a = Math.atan2(z, x), fold = 1 + 0.07 * Math.sin(a * 9) * smooth(1.0, 0.4, y);
      sp.setXYZ(i, x * fold, y, z * fold * 0.82);
    }
    skirt.computeVertexNormals();
    add(skirt, new THREE.MeshStandardMaterial({ color: outfit.bottom, roughness: 0.8, side: THREE.DoubleSide, normalMap: tex.cloth?.normal ?? null, normalScale: new THREE.Vector2(0.4, 0.4) }));
  } else if (outfit.shirt) {
    // 재킷 사이로 보이는 셔츠
    add(tf(new THREE.SphereGeometry(1, 10, 8), { s: [0.05, 0.13, 0.02], p: [0, 1.3, 0.098] }), mat(outfit.shirt, 0.7));
  }
  // 팔: 어깨 → 팔꿈치 → 손. 드레스는 맨팔
  const pose = POSES[outfit.pose] || POSES.rest;
  for (const side of [-1, 1]) {
    const [fwd, out, bend] = side < 0 ? pose.l : pose.r;
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.19, 1.385, 0);
    shoulder.rotation.set(-fwd, 0, side * out);
    g.add(shoulder);
    const sleeve = dress ? skinMat : topMat;
    add(tf(new THREE.SphereGeometry(dress ? 0.048 : 0.062, 10, 8), {}), sleeve, shoulder);
    add(tf(new THREE.CapsuleGeometry(dress ? 0.04 : 0.05, 0.24, 3, 10), { p: [0, -0.15, 0] }), sleeve, shoulder);
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.3, 0);
    elbow.rotation.x = -bend;
    shoulder.add(elbow);
    add(tf(new THREE.CapsuleGeometry(dress ? 0.033 : 0.042, 0.21, 3, 10), { p: [0, -0.13, 0] }), sleeve, elbow);
    add(tf(new THREE.SphereGeometry(1, 10, 8), { s: [0.036, 0.055, 0.022], p: [0, -0.3, 0] }), skinMat, elbow);
  }
  // 머리(몸의 +z가 얼굴 쪽이 되게 반 바퀴 돌린다)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.59, 0.01);
  headGroup.rotation.y = Math.PI;
  g.add(headGroup);
  add(headGeometry(THREE, { wSeg: 24, hSeg: 18 }), skinMat, headGroup);
  add(hairGeometry(THREE, outfit.hair, { wSeg: 24, hSeg: 18 }), mat(hair, 1, { normalMap: tex.hair?.normal ?? null, normalScale: new THREE.Vector2(0.8, 0.8), roughnessMap: tex.hair?.roughness ?? null }), headGroup);
  g.scale.setScalar(k);
  return g;
}

/**
 * 무대 위 출연자들. figures = venue.primitives 중 kind가 'figure'인 것({ base: {x,y,z}, height })
 * 객석(+z)을 보고 서며, 조금씩 다른 쪽으로 몸을 돌린다.
 */
export function standingPeople(THREE, figures, { tex = {} } = {}) {
  const group = new THREE.Group();
  group.name = 'performers';
  figures.forEach((f, i) => {
    const r = rng(i * 104729 + 7);
    const outfit = OUTFITS[i % OUTFITS.length];
    const person = standingFigure(THREE, { outfit, skin: SKIN[Math.floor(r() * 4)], hair: HAIR[Math.floor(r() * 5)], k: (f.height ?? 1.7) / 1.7, tex });
    person.position.set(f.base.x, f.base.y, f.base.z);
    person.rotation.y = (r() - 0.5) * 0.5 - Math.sign(f.base.x) * 0.18; // 양옆 사람은 가운데 쪽으로 조금 돈다
    group.add(person);
  });
  return group;
}

// ---------- 사람 모델(GLB)로 그리기 ----------
// scripts/people-build.mjs가 만든 service-kit/people.glb(Microsoft Rocketbox, MIT)를 쓴다.
//   seated_*   원점 = 머리 꼭대기, 얼굴 −z      standing_*   원점 = 발바닥, 얼굴 +z
// 노드의 userData.height = 모델의 전체 높이(m). 앱에서 GLTFLoader로 읽은 scene을 넘긴다.

/** GLB scene에서 이름이 prefix로 시작하는 메시를 이름순으로 모은다 */
export function peopleModels(people, prefix) {
  const list = [];
  people?.traverse?.((o) => { if (o.isMesh && (o.name || '').startsWith(prefix)) list.push(o); });
  return list.sort((a, b) => (a.name < b.name ? -1 : 1));
}
// 옷 색이 사람마다 조금 달라 보이게 곱하는 색(피부도 같이 곱해지므로 옅게)
const TINT = ['#ffffff', '#f3efe9', '#e6e9f0', '#efe4dc', '#dfe6de', '#f0e2e2', '#d9d9de', '#ebe6d6', '#cfd4dc', '#e8dccf'];
const SEATED_HEIGHT = 1.33; // 머리 꼭대기에서 발바닥까지(앉은 자세). 키 170cm 어른에 맞춘다

/**
 * 앉은 관객을 사람 모델로 그린다. 모델 종류마다 InstancedMesh 하나.
 * @param items  [{ rotY, head: {x,y,z}, top: 머리 꼭대기 높이 }]
 * @param models peopleModels(people, 'seated_')
 */
export function seatedModelPeople(THREE, items, models, { castShadow = false } = {}) {
  const group = new THREE.Group();
  if (!items.length || !models.length) return group;
  const who = items.map((_, i) => { const r = rng(i * 7919 + 13); return { model: Math.floor(r() * models.length), size: 0.97 + r() * 0.06, turn: (r() - 0.5) * 0.3, lean: (r() - 0.5) * 0.06, tint: TINT[Math.floor(r() * TINT.length)] }; });
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  models.forEach((model, mi) => {
    const list = who.map((w, i) => (w.model === mi ? i : -1)).filter((i) => i >= 0);
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(model.geometry, model.material, list.length);
    const fit = SEATED_HEIGHT / (model.userData.height || SEATED_HEIGHT);
    list.forEach((i, k) => {
      const it = items[i], w = who[i];
      e.set(w.lean, it.rotY + w.turn, 0); q.setFromEuler(e);
      mesh.setMatrixAt(k, m.compose(p.set(it.head.x, it.top, it.head.z), q, sc.setScalar(fit * w.size)));
      mesh.setColorAt(k, col.set(w.tint));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.name = model.name;
    mesh.userData.items = list;
    group.add(mesh);
  });
  return group;
}

/** 무대 위 출연자를 사람 모델로 세운다. models = peopleModels(people, 'standing_') */
export function standingModelPeople(THREE, figures, models) {
  const group = new THREE.Group();
  group.name = 'performers';
  figures.forEach((f, i) => {
    const r = rng(i * 104729 + 7);
    const model = models[i % models.length];
    const person = new THREE.Mesh(model.geometry, model.material);
    person.name = model.name;
    person.scale.setScalar((f.height ?? 1.7) / (model.userData.height || 1.75));
    person.position.set(f.base.x, f.base.y, f.base.z);
    person.rotation.y = (r() - 0.5) * 0.5 - Math.sign(f.base.x) * 0.18;
    person.castShadow = true;
    person.receiveShadow = true;
    group.add(person);
  });
  return group;
}
