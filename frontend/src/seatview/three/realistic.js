// 실사 질감 화면. three.js의 물리 기반 재질(PBR)·조명·그림자·톤 매핑으로 공연장을 그린다.
// THREE를 인자로 받으므로 three r155 이상, 번들러(Vite)·CDN 어디서나 같은 코드를 쓴다. three/examples(addons)는 쓰지 않는다.
//
// 공식 3D가 있는 장소(우리금융아트홀)
//   import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
//   import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
//   const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/venues/woori-art-hall.env.glb');
//   const view = buildRealisticVenue(THREE, venue, { renderer, scene, environment: gltf.scene });
//   scene.add(view);
// 공식 3D가 없는 장소는 environment 없이 부르면 생성기 형상에 실사 재질·조명을 입혀 그린다.
//
// 돌려준 Group의 userData는 scene.js와 같은 약속을 지킨다(seatMesh 인스턴스 번호 = venue.seats 순서).
// 그래서 markSeats(색칠)와 pickSeat(누르기)를 그대로 쓴다.

import { buildVenueObject } from './scene.js';
import { colorFor } from '../core/palette.js';
import { seatedPeople, standingPeople, seatedModelPeople, standingModelPeople, peopleModels } from './people.js';

export { createRealisticComposer } from './postfx.js';

/** 렌더러 설정: 색 공간, 톤 매핑, 그림자. 화면을 만들 때 한 번 부른다 */
export function setupRealisticRenderer(THREE, renderer, { shadows = true, exposure = 1.0 } = {}) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  if (shadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }
}

/** 은은한 반사용 환경광(작은 방 + 빛 판). three/examples의 RoomEnvironment 대신 코어만으로 만든다 */
function makeEnvironmentMap(THREE, renderer) {
  const env = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 12), new THREE.MeshBasicMaterial({ color: 0x2b2420, side: THREE.BackSide }));
  env.add(room);
  const panel = (w, h, pos, rot, color, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos);
    m.rotation.set(...rot);
    env.add(m);
  };
  panel(8, 1.2, [0, 2.9, 1], [Math.PI / 2, 0, 0], 0xffe4c4, 2.5); // 객석 천장 조명 줄
  panel(5, 2.5, [0, 1.6, -5.9], [0, 0, 0], 0xfff3e0, 5); // 무대 쪽 밝은 면
  panel(2, 4, [-5.9, 2, 0], [0, Math.PI / 2, 0], 0x9fb3d1, 0.6);
  panel(2, 4, [5.9, 2, 0], [0, -Math.PI / 2, 0], 0x9fb3d1, 0.6);
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(env, 0.04);
  pm.dispose();
  return rt.texture;
}

// ---------- 절차 텍스처(브라우저에서만. Node 테스트에서는 건너뛴다) ----------
const hasCanvas = () => typeof document !== 'undefined' && !!document.createElement;
function canvasTexture(THREE, size, draw, { repeat = 1, srgb = true } = {}) {
  if (!hasCanvas()) return null;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** 결정적 난수(같은 좌석은 늘 같은 옷 색) */
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
}
/** 나무 판 결(무대 바닥 등). base는 '#rrggbb' */
function woodTexture(THREE, base, { planks = 8 } = {}) {
  return canvasTexture(THREE, 512, (g, n) => {
    const r = rng(11);
    g.fillStyle = base;
    g.fillRect(0, 0, n, n);
    const w = n / planks;
    for (let p = 0; p < planks; p++) {
      const shade = (r() - 0.5) * 0.18;
      g.fillStyle = shade > 0 ? `rgba(255,255,255,${shade})` : `rgba(0,0,0,${-shade})`;
      g.fillRect(p * w, 0, w, n);
      for (let k = 0; k < 40; k++) {
        g.strokeStyle = `rgba(0,0,0,${0.03 + r() * 0.05})`;
        g.beginPath();
        const x = p * w + r() * w;
        g.moveTo(x, 0);
        g.bezierCurveTo(x + (r() - 0.5) * 8, n / 3, x + (r() - 0.5) * 8, (2 * n) / 3, x + (r() - 0.5) * 6, n);
        g.stroke();
      }
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(p * w, 0, 1.5, n);
    }
  }, { repeat: 4 });
}
/** 카펫 잡음 */
function carpetTexture(THREE, base) {
  return canvasTexture(THREE, 256, (g, n) => {
    g.fillStyle = base;
    g.fillRect(0, 0, n, n);
    const r = rng(3);
    for (let k = 0; k < 9000; k++) {
      const v = Math.floor(r() * 60);
      g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.04 + v / 1500})`;
      g.fillRect(r() * n, r() * n, 1.2, 1.2);
    }
  }, { repeat: 10 });
}

// ---------- 결(요철) 텍스처: 높이 → 노멀 맵 + 거칠기 맵 ----------
/** 이어 붙여도 경계가 안 보이는 값 잡음(격자 period칸). 0~1 */
function tileNoise(n, period, seed) {
  const r = rng(seed);
  const lat = new Float32Array(period * period);
  for (let i = 0; i < lat.length; i++) lat[i] = r();
  const out = new Float32Array(n * n);
  const sm = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const fx = (x / n) * period, fy = (y / n) * period;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = sm(fx - x0), ty = sm(fy - y0);
    const x1 = (x0 + 1) % period, y1 = (y0 + 1) % period;
    const a = lat[y0 * period + x0], b = lat[y0 * period + x1], c = lat[y1 * period + x0], d = lat[y1 * period + x1];
    out[y * n + x] = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  }
  return out;
}
/** 여러 굵기의 잡음을 겹친 높이(0~1 근처). layers = [[period, 세기], …] */
function layeredHeight(n, layers, seed) {
  const h = new Float32Array(n * n);
  let total = 0;
  layers.forEach(([period, amp], k) => {
    const o = tileNoise(n, period, seed + k * 31);
    for (let i = 0; i < h.length; i++) h[i] += o[i] * amp;
    total += amp;
  });
  for (let i = 0; i < h.length; i++) h[i] /= total;
  return h;
}
/**
 * 높이 배열로 노멀 맵과 거칠기 맵을 만든다. 둘 다 색이 아니라 자료라서 색 공간을 지정하지 않는다(NoColorSpace).
 * tile: 텍스처 한 장이 덮는 길이(m). UV 1 = 1m(boxProjectUV)인 면에 쓰므로 repeat = 1 / tile
 */
function reliefTextures(THREE, n, h, { strength = 2, tile = 1, rough = [0.8, 1] } = {}) {
  const at = (x, y) => h[((y + n) % n) * n + ((x + n) % n)];
  const normal = canvasTexture(THREE, n, (g) => {
    const img = g.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
      img.data[i] = 128 - (dx / len) * 127; img.data[i + 1] = 128 + (dy / len) * 127; img.data[i + 2] = 128 + (1 / len) * 127; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, { repeat: 1 / tile, srgb: false });
  // 거칠기는 초록 채널을 읽는다. 재질의 roughness 값에 곱해지므로 재질 쪽은 1에 가깝게 둔다
  const roughness = canvasTexture(THREE, n, (g) => {
    const img = g.createImageData(n, n);
    for (let i = 0; i < n * n; i++) {
      const v = Math.round(255 * (rough[0] + (rough[1] - rough[0]) * h[i]));
      img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, { repeat: 1 / tile, srgb: false });
  return { normal, roughness };
}
/** 밝기 얼룩(색 맵, sRGB). 흰색에 가까워서 재질 색·인스턴스 색에 곱해도 색이 유지된다 */
function shadeTexture(THREE, n, h, { tile = 1, dark = 0.8 } = {}) {
  return canvasTexture(THREE, n, (g) => {
    const img = g.createImageData(n, n);
    for (let i = 0; i < n * n; i++) {
      const v = Math.round(255 * (dark + (1 - dark) * h[i]));
      img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, { repeat: 1 / tile });
}
/** 의자 밑 그림자(가운데가 진한 타원). 그림자 맵 없이 의자가 바닥에 붙어 보이게 한다 */
function blobTexture(THREE) {
  const t = canvasTexture(THREE, 64, (g, n) => {
    const gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, 'rgba(0,0,0,0.75)');
    gr.addColorStop(0.6, 'rgba(0,0,0,0.4)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, n, n);
  });
  if (t) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/**
 * 결 텍스처 묶음. 한 번 만들어 모든 재질이 같이 쓴다(조명을 바꿔 장면을 다시 만들어도 다시 그리지 않는다).
 * Node(캔버스 없음)에서는 모두 null이고, 재질은 맵 없이 값만으로 그린다.
 */
const kits = new WeakMap();
function textureKit(THREE, maxAniso = 1) {
  let kit = kits.get(THREE);
  if (!kit) {
    if (!hasCanvas()) kit = { velvet: {}, plaster: {}, carpet: {}, cloth: {}, hair: {} };
    else {
      const n = 256;
      // 벨벳: 1mm 굵기 털(잔 잡음) + 손으로 쓸린 자국(굵은 얼룩)
      const pile = layeredHeight(n, [[128, 1], [64, 0.5]], 7);
      const brushed = layeredHeight(n, [[2, 1], [5, 0.6], [128, 0.25]], 19);
      // 벽·천장(칠한 면): 완만한 굴곡 + 잔 요철
      const paint = layeredHeight(n, [[5, 1], [16, 0.5], [48, 0.3], [128, 0.2]], 41);
      // 카펫: 촘촘한 고리 + 밟힌 얼룩
      const loops = layeredHeight(n, [[96, 1], [128, 0.7], [4, 0.35]], 53);
      // 옷감: 가로·세로 실
      const weave = new Float32Array(n * n);
      const wn = tileNoise(n, 64, 61);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) weave[y * n + x] = 0.5 + 0.2 * Math.sin((x / n) * Math.PI * 2 * 48) + 0.2 * Math.sin((y / n) * Math.PI * 2 * 48) + 0.1 * (wn[y * n + x] - 0.5);
      // 머리카락: 위아래로 긴 가닥
      const strands = new Float32Array(n * n);
      const sn = tileNoise(n, 128, 71), sl = tileNoise(n, 8, 73);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) strands[y * n + x] = 0.7 * sn[x] + 0.3 * sl[y * n + x];
      kit = {
        velvet: { ...reliefTextures(THREE, n, pile, { strength: 1.6, tile: 0.22, rough: [0.82, 1] }), shade: shadeTexture(THREE, n, brushed, { tile: 0.45, dark: 0.8 }) },
        plaster: { ...reliefTextures(THREE, n, paint, { strength: 3, tile: 0.9, rough: [0.74, 1] }), shade: shadeTexture(THREE, n, layeredHeight(n, [[3, 1], [9, 0.6], [128, 0.5]], 43), { tile: 2.3, dark: 0.84 }) },
        carpet: reliefTextures(THREE, n, loops, { strength: 3, tile: 0.5, rough: [0.88, 1] }),
        cloth: reliefTextures(THREE, n, weave, { strength: 2, tile: 1 / 3 }),
        hair: reliefTextures(THREE, n, strands, { strength: 4, tile: 1 / 2, rough: [0.45, 0.8] }),
        blob: blobTexture(THREE),
      };
    }
    kits.set(THREE, kit);
  }
  // 비스듬히 보는 바닥·벽에서 결이 뭉개지지 않게 한다
  for (const set of Object.values(kit)) for (const t of set?.isTexture ? [set] : Object.values(set || {})) if (t && t.anisotropy !== maxAniso) { t.anisotropy = maxAniso; t.needsUpdate = true; }
  return kit;
}

/**
 * UV가 없는 형상에 UV를 만든다(상자 투영: 면이 향한 축을 빼고 남은 두 좌표를 그대로 쓴다. UV 1 = 1m).
 * 공식 3D의 단색 면(벽·천장·의자 천)은 UV가 없어서 결 텍스처를 입힐 수 없다. matrix는 형상 좌표 → m 단위 좌표
 */
function boxProjectUV(THREE, geometry, matrix) {
  const pos = geometry.attributes.position, nor = geometry.attributes.normal;
  if (!pos || !nor || geometry.attributes.uv) return;
  const uv = new Float32Array(pos.count * 2);
  const p = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    d.fromBufferAttribute(nor, i);
    if (matrix) { p.applyMatrix4(matrix); d.transformDirection(matrix); }
    const ax = Math.abs(d.x), ay = Math.abs(d.y), az = Math.abs(d.z);
    if (ay >= ax && ay >= az) { uv[2 * i] = p.x; uv[2 * i + 1] = p.z; }
    else if (ax >= az) { uv[2 * i] = p.z; uv[2 * i + 1] = p.y; }
    else { uv[2 * i] = p.x; uv[2 * i + 1] = p.y; }
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// ---------- 공식 3D 재질 손보기 ----------
const isMetal = (name = '') => /metal|chrome|mirror|fencing/i.test(name);
const isWood = (name = '') => /wood|veneer|lumber|bamboo|osb|cork/i.test(name);
function tuneGlbMaterial(THREE, m, opts) {
  if (!m) return m;
  if (!m.userData.seatviewTuned) tuneOnce(THREE, m, opts);
  // 환경광은 장면을 만들 때마다 다시 맞춘다(공연 중에는 객석이 어두우므로 envScale로 줄인다)
  if (opts.envMap) { m.envMap = opts.envMap; m.envMapIntensity = m.userData.seatviewEnv * (opts.envScale ?? 1); }
  return m;
}
function tuneOnce(THREE, m, { maxAniso, kit }) {
  m.userData.seatviewTuned = true;
  const name = m.name || '';
  if (isMetal(name)) { m.metalness = 0.9; m.roughness = 0.3; }
  else if (isWood(name)) {
    // 나무: 바닥 판은 니스 칠한 듯 조금 매끈하게. 색 맵의 밝기를 요철(bump)로도 써서 나뭇결이 빛을 받게 한다
    m.metalness = 0;
    m.roughness = /floor/i.test(name) ? 0.42 : 0.58;
    if (m.map && !m.bumpMap && !m.normalMap) { m.bumpMap = m.map; m.bumpScale = 1.2; }
  } else {
    // 단색 면(벽·천장·바닥): 칠한 면의 잔 요철과 거칠기 얼룩
    m.metalness = 0;
    m.roughness = Math.max(0.85, m.roughness ?? 0.9);
    if (!m.map && !m.normalMap && kit?.plaster.normal) {
      m.normalMap = kit.plaster.normal;
      m.normalScale = new THREE.Vector2(0.55, 0.55);
      m.roughnessMap = kit.plaster.roughness;
      m.roughness = 1;
      m.map = kit.plaster.shade; // 흰색에 가까운 얼룩이라 재질 색에 곱해도 색은 그대로다
    }
  }
  m.userData.seatviewEnv = isMetal(name) ? 1 : isWood(name) ? 0.5 : 0.3;
  for (const key of ['map', 'normalMap', 'roughnessMap']) if (m[key]) m[key].anisotropy = maxAniso;
  m.dithering = true; // 어두운 벽의 완만한 밝기 변화에 띠가 생기지 않게
  m.needsUpdate = true;
  return m;
}
/** 의자 천(벨벳): 털 결 노멀 맵 + 쓸린 자국(밝기 얼룩) + 비스듬히 볼 때 도는 광택(sheen) */
function velvetFrom(THREE, base, { envMap, envScale = 1, kit }) {
  const v = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, // 좌석 색은 인스턴스 색으로 칠한다(markSeats와 같은 방식)
    roughness: 1,
    metalness: 0,
    sheen: 0.8,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(base).lerp(new THREE.Color(0xffffff), 0.3),
    dithering: true,
  });
  const t = kit?.velvet || {};
  if (t.normal) { v.normalMap = t.normal; v.normalScale = new THREE.Vector2(0.45, 0.45); }
  if (t.roughness) v.roughnessMap = t.roughness;
  if (t.shade) v.map = t.shade;
  if (envMap) { v.envMap = envMap; v.envMapIntensity = 0.25 * envScale; }
  return v;
}

// ---------- 좌석 ----------
const seatBasis = (THREE, s, m) => {
  const right = new THREE.Vector3(-s.facing.z, 0, s.facing.x);
  const back = new THREE.Vector3(-s.facing.x, 0, -s.facing.z);
  m.makeBasis(right, new THREE.Vector3(0, 1, 0), back);
  m.setPosition(s.position.x, s.position.y, s.position.z);
  return m;
};

/**
 * 공식 3D의 의자를 좌석 수만큼 복제한다(InstancedMesh). 휠체어석은 의자를 그리지 않는다(바닥 표시판은 따로).
 * chairLow 노드가 있으면 두 벌로 그린다.
 *   먼 의자(chairLow): 인스턴스 번호 = venue.seats 순서. 이 천 부분이 seatMesh(markSeats 색칠·pickSeat의 기준)
 *   가까운 의자(chair): 보는 위치에서 nearRadius 안의 좌석만. mesh.userData.seatIndex[인스턴스 번호] = 좌석 번호
 * 가까운 좌석은 먼 의자 쪽에서 크기 0으로 숨긴다.
 */
function officialChairs(THREE, venue, chairNode, lowNode, { envMap, envScale, maxAniso, nearRadius, kit }) {
  const n = venue.seats.length;
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const basis = venue.seats.map((s) => (s.kind === 'wheelchair' ? null : seatBasis(THREE, s, new THREE.Matrix4())));
  const group = new THREE.Group();
  group.name = 'chairs';
  const levels = { near: [], far: [] };
  const fabricOf = {};
  const velvets = {}; // 가까운 의자와 먼 의자가 천 재질 하나를 같이 쓴다
  let seatColor = '#b3343d';
  const build = (node, level) => {
    node.updateMatrixWorld(true);
    node.traverse((p) => {
      if (!p.isMesh) return;
      const fabric = /B06|fabric|velvet/i.test(p.material?.name || '');
      let material;
      if (fabric) {
        seatColor = `#${p.material.color.getHexString()}`;
        material = velvets[seatColor] ??= velvetFrom(THREE, seatColor, { envMap, envScale, kit });
      } else material = tuneGlbMaterial(THREE, p.material, { envMap, envScale, maxAniso, kit });
      const geometry = p.geometry.clone().applyMatrix4(p.matrixWorld);
      boxProjectUV(THREE, geometry); // 천에는 UV가 없다. 의자 좌표(m)로 만든다
      const inst = new THREE.InstancedMesh(geometry, material, n);
      inst.frustumCulled = false; // 인스턴스를 바꿔 끼우므로 경계 구를 믿지 않는다
      inst.receiveShadow = true;
      if (fabric) {
        const base = new THREE.Color(seatColor);
        for (let i = 0; i < n; i++) inst.setColorAt(i, base);
        inst.instanceColor.needsUpdate = true;
        inst.name = level === 'near' ? 'seatsNear' : 'seats';
        fabricOf[level] = inst;
      }
      levels[level].push(inst);
      group.add(inst);
    });
  };
  build(chairNode, 'near');
  if (lowNode) build(lowNode, 'far');
  // 의자 밑 그림자(좌석마다 납작한 판 하나). 그림자 맵을 쓰지 않고도 의자가 바닥에 붙어 보인다
  if (kit?.blob) {
    const quad = new THREE.PlaneGeometry(0.62, 0.78).rotateX(-Math.PI / 2).translate(0, 0.012, 0.06);
    const blobs = new THREE.InstancedMesh(quad, new THREE.MeshBasicMaterial({ map: kit.blob, transparent: true, depthWrite: false, toneMapped: false }), n);
    basis.forEach((b, i) => blobs.setMatrixAt(i, b ?? zero));
    blobs.instanceMatrix.needsUpdate = true;
    blobs.frustumCulled = false;
    blobs.name = 'chairShadows';
    group.add(blobs);
  }
  const all = () => [...levels.near, ...levels.far];

  if (!lowNode) {
    // 한 벌뿐이면 모든 좌석을 자세한 의자로
    levels.near.forEach((m) => basis.forEach((b, i) => m.setMatrixAt(i, b ?? zero)));
    return { group, seatMesh: fabricOf.near, pickMeshes: [fabricOf.near], setViewpoint: () => false, syncColors: () => {}, seatColor };
  }
  const seatIndex = new Int32Array(n);
  fabricOf.near.userData.seatIndex = seatIndex;
  let nearList = [];
  const syncColors = () => {
    const src = fabricOf.far.instanceColor, dst = fabricOf.near.instanceColor;
    nearList.forEach((si, k) => { dst.array[3 * k] = src.array[3 * si]; dst.array[3 * k + 1] = src.array[3 * si + 1]; dst.array[3 * k + 2] = src.array[3 * si + 2]; });
    dst.needsUpdate = true;
  };
  let last = null;
  /** 보는 위치(카메라 위치)를 알려 주면 그 둘레 의자만 자세히 그린다. 바뀐 게 있으면 true */
  const setViewpoint = (pos) => {
    if (last && pos && Math.hypot(pos.x - last.x, pos.y - last.y, pos.z - last.z) < 0.5) return false;
    last = pos ? { x: pos.x, y: pos.y, z: pos.z } : null;
    const list = [];
    venue.seats.forEach((s, i) => {
      if (!basis[i]) return;
      if (pos && Math.hypot(s.position.x - pos.x, s.position.y + 1 - pos.y, s.position.z - pos.z) < nearRadius) list.push(i);
    });
    const isNear = new Uint8Array(n);
    list.forEach((i) => { isNear[i] = 1; });
    for (const m of levels.far) basis.forEach((b, i) => m.setMatrixAt(i, b && !isNear[i] ? b : zero));
    for (const m of levels.near) {
      list.forEach((si, k) => m.setMatrixAt(k, basis[si]));
      m.count = list.length;
    }
    list.forEach((si, k) => { seatIndex[k] = si; });
    nearList = list;
    for (const m of all()) m.instanceMatrix.needsUpdate = true;
    syncColors();
    return true;
  };
  setViewpoint(null);
  return { group, seatMesh: fabricOf.far, pickMeshes: [fabricOf.near, fabricOf.far], setViewpoint, syncColors, seatColor };
}

/** 공식 3D가 없을 때: 둥근 모서리 의자(앉는 부분·등받이)를 생성기 상자 위치에 그린다 */
function roundedUnitBox(THREE, radius = 0.18) {
  const r = radius;
  const s = new THREE.Shape();
  s.moveTo(-0.5 + r, -0.5);
  s.lineTo(0.5 - r, -0.5); s.quadraticCurveTo(0.5, -0.5, 0.5, -0.5 + r);
  s.lineTo(0.5, 0.5 - r); s.quadraticCurveTo(0.5, 0.5, 0.5 - r, 0.5);
  s.lineTo(-0.5 + r, 0.5); s.quadraticCurveTo(-0.5, 0.5, -0.5, 0.5 - r);
  s.lineTo(-0.5, -0.5 + r); s.quadraticCurveTo(-0.5, -0.5, -0.5 + r, -0.5);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.8, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.08, bevelSegments: 3, curveSegments: 4 });
  g.center();
  g.computeVertexNormals();
  return g;
}

// ---------- 조명 ----------
/**
 * 공연장 조명. mode: 'show'(공연 중: 객석 어둡고 무대 밝음) | 'house'(입장 때: 객석 밝음)
 * 무대 쪽 조명 세 대 중 가운데 한 대만 그림자를 만든다(배우 그림자).
 */
export function addTheaterLights(THREE, scene, venue, { mode = 'show' } = {}) {
  const group = new THREE.Group();
  group.name = 'lights';
  const show = mode === 'show';
  const t = venue.focus.target;
  const stageY = venue.focus.reference?.bottom?.y ?? 0;
  const { minX, maxX, minZ, maxZ, maxY } = venue.bounds;
  const hallMidZ = (minZ + maxZ) / 2;
  const hemi = new THREE.HemisphereLight(0xffe9d2, 0x2a211c, show ? 0.13 : 1.4);
  group.add(hemi);
  // 객석 천장 조명(가로 2줄 × 세로 3줄)
  const houseY = Math.max(maxY + 3, 10);
  for (const x of [minX * 0.45, maxX * 0.45]) for (const zf of [0.25, 0.55, 0.85]) {
    const p = new THREE.PointLight(0xffd9b0, show ? 12 : 260, 0, 2);
    p.position.set(x, houseY, minZ + (maxZ - minZ) * zf);
    group.add(p);
  }
  if (venue.focus.type === 'proscenium' || venue.focus.type === 'screen' || venue.focus.reference?.label === '출연자') {
    // 객석 앞쪽 천장에서 무대를 비추는 조명 3대
    const aim = new THREE.Object3D();
    aim.position.set(t.x, stageY + 0.8, t.z);
    group.add(aim);
    // 객석 천장 앞쪽 조명 다리에서 무대를 비추는 조명 3대. 빛 테두리가 프로시니엄 벽에 걸리지 않게 좁게
    const frontZ = Math.max(8, hallMidZ * 0.7);
    const foh = new THREE.Vector3(0, stageY + 9, frontZ);
    const span = Math.hypot(foh.y - (stageY + 0.8), foh.z - t.z);
    const ang = Math.atan(6.5 / span);
    [-5, 0, 5].forEach((x, i) => {
      const s = new THREE.SpotLight(0xfff1dc, (show ? 4 : 2.5) * span * span, 0, ang, 0.6, 2);
      s.position.set(x, foh.y, foh.z);
      s.target = aim;
      if (i === 1) {
        s.castShadow = true;
        s.shadow.mapSize.set(2048, 2048);
        s.shadow.bias = -0.0004;
        s.shadow.normalBias = 0.02;
        s.shadow.camera.near = 2;
        s.shadow.camera.far = 80;
      }
      group.add(s);
    });
    // 무대 위·뒤에서 내려오는 조명. 가운데는 푸른빛 윗조명, 양옆은 색이 다른 뒷조명(출연자 윤곽에 빛 테두리가 생긴다)
    const tops = show
      ? [[0, 0xcfe0ff, 1000, Math.PI / 6.5, -0.6], [-5.5, 0xffb37a, 700, Math.PI / 7, -3], [5.5, 0xb8a8ff, 700, Math.PI / 7, -3]]
      : [[0, 0xcfe0ff, 500, Math.PI / 5, -2]];
    for (const [x, color, cd, angle, back] of tops) {
      const top = new THREE.SpotLight(color, cd, 0, angle, 0.8, 2);
      top.position.set(t.x + x * 0.55, stageY + 10.5, t.z + back);
      const topAim = new THREE.Object3D();
      topAim.position.set(t.x + x * 0.8, stageY, t.z + (x ? 0.8 : 0.6));
      top.target = topAim;
      group.add(top, topAim);
      // 옅은 안개에 비친 빛줄기
      if (show) group.add(lightBeam(THREE, top.position, topAim.position, Math.tan(angle) * top.position.distanceTo(topAim.position) * 0.8, color, x ? 0.2 : 0.13));
    }
    // 밝은 무대에서 객석으로 되비치는 빛. 무대에 가까운 벽·앞줄일수록 밝아서 공간에 깊이가 생긴다(그림자 없음)
    const bounce = new THREE.PointLight(0xffdcbc, show ? 90 : 30, 0, 2);
    bounce.position.set(t.x, stageY + 4, t.z + 1);
    bounce.name = 'stageBounce';
    group.add(bounce);
  } else {
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(40, 80, 30);
    group.add(sun);
  }
  scene.add(group);
  return group;
}

/**
 * 빛줄기(안개에 비친 조명). 원뿔 겉면을 더하기 혼합으로 그리고, 비스듬히 보이는 가장자리는 옅게 해서 속이 찬 빛처럼 보이게 한다.
 * 깊이는 쓰지 않으므로(depthWrite false) 뒤에 있는 것을 가리지 않는다. userData.noAO: 후처리 음영 계산에서 뺀다.
 */
function lightBeam(THREE, from, to, endRadius, color, strength) {
  const len = from.distanceTo(to);
  const geometry = new THREE.CylinderGeometry(0.12, endRadius, 1, 40, 1, true).translate(0, -0.5, 0);
  const material = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, strength: { value: strength } },
    vertexShader: `
      varying vec3 vN; varying vec3 vV; varying float vT;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vT = -position.y;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 color; uniform float strength; varying vec3 vN; varying vec3 vV; varying float vT;
      void main() {
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);
        float a = edge * mix(1.0, 0.12, smoothstep(0.0, 1.0, vT)) * strength;
        gl_FragColor = vec4(color * a, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(geometry, material);
  beam.position.copy(from);
  beam.scale.set(1, len, 1);
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3().subVectors(to, from).normalize());
  beam.userData.noAO = true;
  beam.name = 'lightBeam';
  beam.renderOrder = 5;
  return beam;
}

// ---------- 무대 막 ----------
/** 주름 잡힌 천(막). 가운데가 원점, +z가 객석 쪽. UV 1 = 1m. scallop: 아랫단이 물결치는 깊이(m) */
function drape(THREE, w, h, { pleat = 0.34, depth = 0.1, scallop = 0 } = {}) {
  const g = new THREE.PlaneGeometry(w, h, Math.max(8, Math.ceil(w / 0.035)), scallop ? 6 : 2);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    let y = p.getY(i);
    const fold = Math.sin((x / pleat) * Math.PI * 2) + 0.45 * Math.sin((x / (pleat * 2.7)) * Math.PI * 2 + 1.3);
    if (scallop) y -= scallop * Math.abs(Math.sin((x / (pleat * 5)) * Math.PI)) * (0.5 - y / h);
    p.setXYZ(i, x, y, fold * depth);
    uv.setXY(i, x + w / 2, y + h / 2);
  }
  g.computeVertexNormals();
  return g;
}
/**
 * 프로시니엄 무대의 막: 앞막(붉은 벨벳, 양옆으로 걷힌 모습)과 머리막, 무대 옆·위를 가리는 검은 막.
 * 공식 3D의 빈 무대 옆·위(조명 다리, 옆 벽)가 그대로 보이면 공연 중 같지 않다. 연기 구역(coveragePoints 안쪽)은 가리지 않게 가장자리에만 둔다.
 */
function stageDressing(THREE, venue, { kit, envMap, envScale }) {
  const st = venue.focus;
  const cp = st.coveragePoints;
  if (st.type !== 'proscenium' || !cp || cp.length < 2) return null;
  const stageY = st.reference?.bottom?.y ?? 0;
  const cx = (cp[0].x + cp[1].x) / 2, half = Math.abs(cp[1].x - cp[0].x) / 2;
  const openH = 2 * (cp[0].y - stageY), zP = cp[0].z;
  const g = new THREE.Group();
  g.name = 'stageDressing';
  const velvet = (color, sheen) => {
    const m = new THREE.MeshPhysicalMaterial({ color, roughness: 1, metalness: 0, sheen, sheenRoughness: 0.5, sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.4), side: THREE.DoubleSide, dithering: true });
    if (kit?.velvet.normal) { m.normalMap = kit.velvet.normal; m.normalScale = new THREE.Vector2(0.4, 0.4); m.map = kit.velvet.shade; }
    if (envMap) { m.envMap = envMap; m.envMapIntensity = 0.2 * envScale; }
    return m;
  };
  const red = velvet(0x7c1622, 1), black = velvet(0x0c0c0e, 0.3);
  const hang = (geometry, material, x, y, z) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.receiveShadow = true; g.add(mesh); return mesh; };
  // 머리막: 프로시니엄 윗변 바로 뒤
  hang(drape(THREE, half * 2 + 1.6, 2.2, { pleat: 0.3, depth: 0.09, scallop: 0.3 }), red, cx, stageY + openH - 0.7, zP - 0.45);
  // 앞막: 양옆으로 걷혀 모인 모습(주름이 깊다)
  for (const side of [-1, 1]) hang(drape(THREE, 2, openH + 0.4, { pleat: 0.26, depth: 0.16 }), red, cx + side * (half + 0.45), stageY + (openH + 0.4) / 2, zP - 0.7);
  // 옆막·윗막(검정): 연기 구역 양옆과 위쪽 빈 곳을 가린다
  for (const dz of [-0.3, -2.9]) {
    for (const side of [-1, 1]) hang(drape(THREE, 3.4, openH + 1, { pleat: 0.4, depth: 0.08 }), black, cx + side * (half + 1.9), stageY + (openH + 1) / 2, st.target.z + dz);
    hang(drape(THREE, half * 2 + 7, 2.6, { pleat: 0.4, depth: 0.08 }), black, cx, stageY + openH + 1.5, st.target.z + dz);
  }
  return g;
}

// ---------- 사람 ----------
/**
 * 관객(사람 모양). 위치·치수는 audienceBoxes와 같다(머리 꼭대기 = 눈 + 0.12m, 앞사람 머리 위 여유 계산과 같은 기준).
 * @param options { exclude: 비워 둘 좌석 코드, occupied: (seat) => boolean, people: 사람 모델(GLTF의 scene, service-kit/people.glb). 없으면 코드로 빚은 형상 }
 */
export function buildRealisticAudience(THREE, venue, { exclude = [], occupied, people } = {}) {
  const skip = new Set(exclude);
  const items = [];
  for (const s of venue.seats) {
    if (skip.has(s.seatCode) || s.kind === 'wheelchair') continue;
    if (occupied && !occupied(s)) continue;
    const rotY = Math.atan2(-s.facing.x, -s.facing.z);
    // 어깨선(목이 시작되는 곳) = 눈 − 0.19m, 머리 중심 = 눈 + 0.01m(머리 꼭대기 = 눈 + 0.12m)
    items.push({
      rotY,
      shoulder: { x: s.position.x - s.facing.x * 0.1, y: s.eye.y - 0.19, z: s.position.z - s.facing.z * 0.1 },
      head: { x: s.position.x - s.facing.x * 0.08, y: s.eye.y + 0.01, z: s.position.z - s.facing.z * 0.08 },
      top: s.eye.y + 0.12,
    });
  }
  const models = peopleModels(people, 'seated_');
  const g = models.length ? seatedModelPeople(THREE, items, models) : seatedPeople(THREE, items, { tex: textureKit(THREE) });
  g.name = `audience:${venue.id}`;
  return g;
}

/** 무대 위 출연자. 서 있는 사람을 생성기의 figure 위치(무대 위 기준점)에 세운다 */
function performers(THREE, venue, people) {
  const figures = venue.primitives.filter((p) => p.kind === 'figure');
  const models = peopleModels(people, 'standing_');
  return models.length ? standingModelPeople(THREE, figures, models) : standingPeople(THREE, figures, { tex: textureKit(THREE) });
}

/** 무대 뒤 막(공연 중 느낌의 은은한 색 그라데이션). 공식 3D의 빈 무대가 너무 휑해 보이지 않게 연기 구역 바로 뒤에 세운다 */
function backdrop(THREE, venue) {
  const st = venue.focus;
  const cp = st.coveragePoints;
  if (st.type !== 'proscenium' || !cp || cp.length < 2) return null;
  const stageY = st.reference?.bottom?.y ?? 0;
  const w = Math.abs(cp[1].x - cp[0].x) + 9; // 옆자리에서 봐도 끝이 보이지 않게 프로시니엄 폭보다 넓게
  const h = Math.max(4, 2 * (cp[0].y - stageY) + 2.5);
  const tex = canvasTexture(THREE, 256, (g, n) => {
    const gr = g.createLinearGradient(0, 0, 0, n);
    gr.addColorStop(0, '#0d1630');
    gr.addColorStop(0.6, '#2b2f6b');
    gr.addColorStop(1, '#7a4a35');
    g.fillStyle = gr;
    g.fillRect(0, 0, n, n);
  });
  const mat = new THREE.MeshStandardMaterial({ color: tex ? 0xffffff : 0x2a3566, map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: tex ? 0.35 : 0, roughness: 1, dithering: true });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  // 기준 배우 위치(연기 구역 가운데)에서 3.5m 뒤
  mesh.position.set(st.target.x, stageY + h / 2, st.target.z - 3.5);
  mesh.receiveShadow = true;
  mesh.name = 'backdrop';
  return mesh;
}

/**
 * 실사 질감 장면을 만든다.
 * @param options {
 *   renderer           WebGLRenderer (환경광·텍스처 품질에 씀. 없어도 됨)
 *   scene              조명을 이 장면에 더한다(없으면 조명 없이 Group만)
 *   environment        공식 3D(GLTF의 scene). 'venue'와 'chair' 노드가 있어야 한다
 *   lighting           'show' | 'house'
 *   performers         무대 위 사람 표시(기본 true)
 *   people             사람 모델(GLTF의 scene, service-kit/people.glb). 출연자를 이 모델로 세운다. 없으면 코드로 빚은 형상
 *   stageDressing      무대 막(앞막·머리막·옆막) 표시(기본 true)
 *   nearChairRadius    이 거리(m) 안의 의자만 자세한 의자로 그린다(기본 8). Infinity면 모두 자세히
 * }
 * @returns THREE.Group. userData = { seatMesh, backMesh, seatColor, lights, source: 'official' | 'model', setViewpoint(position) }
 *   scene을 넘기면 그릴 때마다 카메라 위치로 가까운 의자를 알아서 고른다. 안 넘겼으면 카메라를 옮긴 뒤 setViewpoint(camera.position)을 부른다.
 */
export function buildRealisticVenue(THREE, venue, options = {}) {
  const { renderer, scene, environment, lighting = 'show' } = options;
  if (renderer) setupRealisticRenderer(THREE, renderer, { shadows: true });
  const envMap = renderer ? makeEnvironmentMap(THREE, renderer) : null;
  const maxAniso = renderer?.capabilities?.getMaxAnisotropy?.() ?? 1;
  const kit = textureKit(THREE, maxAniso);
  const envScale = lighting === 'show' ? 0.4 : 1; // 공연 중에는 객석 불이 꺼져 있다
  const group = new THREE.Group();
  group.name = `realistic:${venue.id}`;

  const venueNode = environment?.getObjectByName?.('venue');
  const chairNode = environment?.getObjectByName?.('chair');
  let seatMesh = null, backMesh = null, seatColor = colorFor('seat', venue.settings.colors || {}), source = 'model';
  let setViewpoint = () => false;
  let extra = {};

  if (venueNode && chairNode) {
    source = 'official';
    const building = venueNode.clone(true);
    building.updateMatrixWorld(true);
    building.traverse((o) => {
      if (!o.isMesh) return;
      boxProjectUV(THREE, o.geometry, o.matrixWorld); // 단색 면에는 UV가 없다. 한 번 만들면 형상에 남는다
      o.material = Array.isArray(o.material) ? o.material.map((mm) => tuneGlbMaterial(THREE, mm, { envMap, envScale, maxAniso, kit })) : tuneGlbMaterial(THREE, o.material, { envMap, envScale, maxAniso, kit });
      o.receiveShadow = true;
      o.castShadow = false;
    });
    group.add(building);
    const lowNode = environment.getObjectByName?.('chairLow');
    const chairs = officialChairs(THREE, venue, chairNode, lowNode, { envMap, envScale, maxAniso, kit, nearRadius: options.nearChairRadius ?? 8 });
    group.add(chairs.group);
    seatMesh = chairs.seatMesh;
    seatColor = chairs.seatColor;
    setViewpoint = chairs.setViewpoint;
    extra = { pickMeshes: chairs.pickMeshes, onMarks: chairs.syncColors };
    // 휠체어석 바닥 표시
    const wc = venue.seats.map((s, i) => [s, i]).filter(([s]) => s.kind === 'wheelchair');
    if (wc.length) {
      const plate = new THREE.InstancedMesh(new THREE.BoxGeometry(0.8, 0.02, 1.1), new THREE.MeshStandardMaterial({ color: 0x4f7bb8, roughness: 0.8 }), wc.length);
      const m = new THREE.Matrix4();
      wc.forEach(([s], k) => plate.setMatrixAt(k, seatBasis(THREE, s, m).multiply(new THREE.Matrix4().makeTranslation(0, 0.01, 0.1))));
      plate.instanceMatrix.needsUpdate = true;
      plate.name = 'wheelchairSpaces';
      group.add(plate);
    }
  } else {
    // 생성기 형상 + 실사 재질
    const base = buildVenueObject(THREE, venue, options);
    const rounded = roundedUnitBox(THREE);
    const tex = {
      stage: woodTexture(THREE, '#2b2420'),
      riser: carpetTexture(THREE, '#5a4a45'),
      floor: carpetTexture(THREE, '#4a3c38'),
      hallfloor: carpetTexture(THREE, '#3a302d'),
    };
    base.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const old = o.material;
      if (o === base.userData.seatMesh || o === base.userData.backMesh) {
        o.geometry = rounded;
        o.material = velvetFrom(THREE, base.userData.seatColor, { envMap, envScale, kit });
        return;
      }
      const name = Object.keys(tex).find((k) => old.color && old.color.getHexString() === new THREE.Color(colorFor(k, venue.settings.colors || {})).getHexString());
      const mat = new THREE.MeshStandardMaterial({ color: old.color, roughness: name === 'stage' ? 0.6 : 0.9, metalness: 0, side: old.side, emissive: old.emissive, emissiveIntensity: old.emissiveIntensity });
      if (name && tex[name]) { mat.map = tex[name]; mat.color = new THREE.Color(0xffffff); }
      if (name === 'stage' && mat.map) { mat.bumpMap = mat.map; mat.bumpScale = 1.2; mat.roughness = 0.45; }
      else if (name && kit.carpet.normal) { mat.normalMap = kit.carpet.normal; mat.normalScale = new THREE.Vector2(0.6, 0.6); mat.roughnessMap = kit.carpet.roughness; mat.roughness = 1; }
      mat.dithering = true;
      if (envMap) { mat.envMap = envMap; mat.envMapIntensity = 0.3 * envScale; }
      o.material = mat;
      o.receiveShadow = true;
    });
    // 기존 주황 기둥 모양 출연자는 사람 모양으로 바꾼다
    base.children.filter((c) => c.geometry && c.geometry.type === 'CapsuleGeometry').forEach((c) => base.remove(c));
    group.add(base);
    seatMesh = base.userData.seatMesh;
    backMesh = base.userData.backMesh;
    seatColor = base.userData.seatColor;
  }
  if (options.performers !== false) group.add(performers(THREE, venue, options.people));
  const bd = options.backdrop === false ? null : backdrop(THREE, venue);
  if (bd) group.add(bd);
  const dressing = options.stageDressing === false ? null : stageDressing(THREE, venue, { kit, envMap, envScale });
  if (dressing) group.add(dressing);
  const lights = scene ? addTheaterLights(THREE, scene, venue, { mode: lighting }) : null;
  if (scene && !scene.background) scene.background = new THREE.Color(0x07070a);
  group.userData = { venueId: venue.id, seatMesh, backMesh, seatColor, lights, source, setViewpoint, ...extra };
  // 장면을 그릴 때마다 카메라 위치로 가까운 의자를 고른다(scene.onBeforeRender는 그리기 직전에 불린다)
  if (scene && source === 'official') {
    const prev = scene.onBeforeRender;
    scene.onBeforeRender = function (r, sc, camera, ...rest) {
      setViewpoint(camera.getWorldPosition(new THREE.Vector3()));
      return prev?.call(this, r, sc, camera, ...rest);
    };
  }
  return group;
}

/** 전체 보기 카메라 위치(실내 장소는 무대 위에서 객석을 보는 각도. 천장에 가리지 않는다) */
export function insideOverviewPose(venue) {
  const { minZ, maxZ, maxY } = venue.bounds;
  const stageY = venue.focus.reference?.bottom?.y ?? 0;
  return {
    position: { x: 0, y: stageY + Math.max(6, maxY * 0.55), z: Math.min(-2, minZ - 3) },
    target: { x: 0, y: maxY * 0.35, z: (minZ + maxZ) / 2 + 2 },
  };
}

/**
 * 좌석에 앉은 채로 끌어서 둘러보기. setCameraToSeat로 카메라를 둔 다음 부른다.
 * @returns { reset(), dispose(), yawDeg, pitchDeg }. onChange는 시점이 바뀔 때마다 불린다(다시 그리기)
 */
export function createSeatLook(THREE, camera, dom, { maxYawDeg = 80, maxPitchDeg = 40, degPerPixel = 0.2, zoom = true, onChange } = {}) {
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const baseYaw = Math.atan2(-dir.x, -dir.z);
  const basePitch = Math.asin(Math.max(-1, Math.min(1, dir.y)));
  const baseFov = camera.fov;
  let yaw = 0, pitch = 0, drag = null;
  const rad = Math.PI / 180;
  const apply = () => {
    camera.rotation.order = 'YXZ';
    camera.rotation.set(basePitch + pitch, baseYaw + yaw, 0);
    camera.updateMatrixWorld();
    onChange?.();
  };
  const down = (e) => { drag = { x: e.clientX, y: e.clientY, yaw, pitch }; dom.setPointerCapture?.(e.pointerId); };
  const move = (e) => {
    if (!drag) return;
    const k = degPerPixel * (camera.fov / baseFov);
    yaw = Math.max(-maxYawDeg * rad, Math.min(maxYawDeg * rad, drag.yaw + (e.clientX - drag.x) * k * rad));
    pitch = Math.max(-maxPitchDeg * rad, Math.min(maxPitchDeg * rad, drag.pitch + (e.clientY - drag.y) * k * rad));
    apply();
  };
  const up = () => { drag = null; };
  const wheel = (e) => {
    if (!zoom) return;
    e.preventDefault();
    camera.fov = Math.max(12, Math.min(baseFov, camera.fov * (e.deltaY > 0 ? 1.08 : 0.92)));
    camera.updateProjectionMatrix();
    onChange?.();
  };
  dom.addEventListener('pointerdown', down);
  dom.addEventListener('pointermove', move);
  dom.addEventListener('pointerup', up);
  dom.addEventListener('pointerleave', up);
  dom.addEventListener('wheel', wheel, { passive: false });
  apply();
  return {
    reset() { yaw = 0; pitch = 0; camera.fov = baseFov; camera.updateProjectionMatrix(); apply(); },
    dispose() {
      dom.removeEventListener('pointerdown', down);
      dom.removeEventListener('pointermove', move);
      dom.removeEventListener('pointerup', up);
      dom.removeEventListener('pointerleave', up);
      dom.removeEventListener('wheel', wheel);
    },
    get yawDeg() { return yaw / rad; },
    get pitchDeg() { return pitch / rad; },
  };
}
