// three.js 렌더링 층. 생성기 결과(generateVenue)를 THREE.Group으로 바꾼다.
// THREE를 인자로 받으므로 어떤 버전·번들러(Vite, CDN)에서도 같은 코드를 쓴다. r150 이상에서 동작하도록 썼다.
//
//   import * as THREE from 'three';
//   import { generateVenue } from '../index.js';
//   import { buildVenueObject, setCameraToSeat, addDefaultLights } from './scene.js';
//
//   const venue = generateVenue(config);
//   scene.add(buildVenueObject(THREE, venue));
//   addDefaultLights(THREE, scene);
//   setCameraToSeat(camera, venue, '1F-B-15-17');

import { colorFor } from '../core/palette.js';
import { audienceBoxes } from '../core/audience.js';

function makeMaterials(THREE, overrides) {
  const cache = new Map();
  return (name, { flat = false, white = false } = {}) => {
    const key = `${name}|${flat}|${white}`;
    if (!cache.has(key)) {
      const color = white ? '#ffffff' : colorFor(name, overrides);
      const opts = { color, roughness: 0.88, metalness: 0 };
      if (flat) opts.side = THREE.DoubleSide;
      if (name === 'screen') Object.assign(opts, { emissive: colorFor('screen', overrides), emissiveIntensity: 0.45 });
      cache.set(key, new THREE.MeshStandardMaterial(opts));
    }
    return cache.get(key);
  };
}

function primitiveToMesh(THREE, p, mat, unitBox) {
  const flat = p.layer < 10;
  if (p.kind === 'box') {
    const m = new THREE.Mesh(unitBox, mat(p.material, { flat }));
    m.scale.set(p.size.x, p.size.y, p.size.z);
    m.position.set(p.center.x, p.center.y, p.center.z);
    m.rotation.y = p.rotY || 0;
    return m;
  }
  if (p.kind === 'cylinder') {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(p.radius, p.radius, p.height, 20), mat(p.material));
    m.position.set(p.center.x, p.center.y, p.center.z);
    return m;
  }
  if (p.kind === 'figure') {
    const r = 0.2;
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.1, p.height - 2 * r), 4, 10), mat('figure'));
    m.position.set(p.base.x, p.base.y + p.height / 2, p.base.z);
    return m;
  }
  if (p.kind === 'panel') {
    // 한 면짜리 판(객석 벽·천장). 법선 쪽에서만 보이게 꼭짓점 순서를 맞춘다
    const [a, b, c, d] = p.points;
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
    const facing = (uy * vz - uz * vy) * p.normal.x + (uz * vx - ux * vz) * p.normal.y + (ux * vy - uy * vx) * p.normal.z > 0;
    const q = facing ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(q.flatMap((v) => [v.x, v.y, v.z]), 3));
    g.computeVertexNormals();
    return new THREE.Mesh(g, mat(p.material));
  }
  if (p.kind === 'polygon') {
    // ShapeGeometry는 XY 평면에 생기므로 (x, -z)로 그린 뒤 X축으로 -90° 눕힌다 → (x, 0, z)
    const shape = new THREE.Shape(p.points.map(([x, z]) => new THREE.Vector2(x, -z)));
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat(p.material, { flat: true }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = p.y;
    return m;
  }
  throw new Error(`알 수 없는 형상: ${p.kind}`);
}

function instancedBoxes(THREE, boxes, geometry, material) {
  const mesh = new THREE.InstancedMesh(geometry, material, boxes.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const pos = new THREE.Vector3();
  const s = new THREE.Vector3();
  boxes.forEach((b, i) => {
    e.set(0, b.rotY || 0, 0);
    q.setFromEuler(e);
    pos.set(b.center.x, b.center.y, b.center.z);
    s.set(b.size.x, b.size.y, b.size.z);
    m.compose(pos, q, s);
    mesh.setMatrixAt(i, m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

/**
 * @param THREE  three.js 모듈
 * @param venue  generateVenue()의 결과
 * @returns THREE.Group. group.userData.seatMesh(앉는 부분)와 backMesh(등받이)는 InstancedMesh이고 인스턴스 번호 = venue.seats 순서
 */
export function buildVenueObject(THREE, venue, { colors } = {}) {
  const overrides = { ...(venue.settings.colors || {}), ...(colors || {}) };
  const mat = makeMaterials(THREE, overrides);
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const group = new THREE.Group();
  group.name = `venue:${venue.id}`;

  for (const p of venue.primitives) group.add(primitiveToMesh(THREE, p, mat, unitBox));

  if (venue.instances.treads.length) {
    const treads = instancedBoxes(THREE, venue.instances.treads, unitBox, mat('riser'));
    treads.name = 'treads';
    group.add(treads);
  }
  let seatMesh = null;
  if (venue.instances.seats.length) {
    seatMesh = instancedBoxes(THREE, venue.instances.seats, unitBox, mat('seat', { white: true }));
    seatMesh.name = 'seats';
    const base = new THREE.Color(colorFor('seat', overrides));
    for (let i = 0; i < venue.instances.seats.length; i++) seatMesh.setColorAt(i, base);
    if (seatMesh.instanceColor) seatMesh.instanceColor.needsUpdate = true;
    group.add(seatMesh);
  }
  let backMesh = null;
  if (venue.instances.seatBacks?.length) {
    backMesh = instancedBoxes(THREE, venue.instances.seatBacks, unitBox, mat('seat', { white: true }));
    backMesh.name = 'seatBacks';
    const base = new THREE.Color(colorFor('seat', overrides));
    for (let i = 0; i < venue.instances.seatBacks.length; i++) backMesh.setColorAt(i, base);
    if (backMesh.instanceColor) backMesh.instanceColor.needsUpdate = true;
    group.add(backMesh);
  }
  group.userData = { venueId: venue.id, seatMesh, backMesh, seatColor: colorFor('seat', overrides) };
  return group;
}

/** 특정 좌석들의 색을 바꾼다. marks: { [seatCode]: '#rrggbb' }. 나머지는 원래 좌석 색으로 되돌린다 */
export function markSeats(THREE, group, venue, marks = {}) {
  const base = new THREE.Color(group.userData.seatColor);
  const c = new THREE.Color();
  for (const mesh of [group.userData.seatMesh, group.userData.backMesh]) {
    if (!mesh) continue;
    venue.seats.forEach((s, i) => {
      mesh.setColorAt(i, marks[s.seatCode] ? c.set(marks[s.seatCode]) : base);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  group.userData.onMarks?.(marks); // 실사 화면(realistic.js)은 가까운 의자에도 같은 색을 옮긴다
}

/**
 * 관객을 앉힌다. 돌려준 Group을 scene에 더하고, 빼려면 scene.remove 한다.
 * @param options { exclude: 비워 둘 좌석 코드(비교하는 두 자리), occupied: (seat) => boolean, color }
 */
export function buildAudience(THREE, venue, options = {}) {
  const { torsos, heads, seatCodes } = audienceBoxes(venue, options);
  const group = new THREE.Group();
  group.name = `audience:${venue.id}`;
  if (!torsos.length) return group;
  const material = new THREE.MeshStandardMaterial({ color: options.color || colorFor('audience', venue.settings.colors || {}), roughness: 0.95, metalness: 0 });
  const torsoMesh = instancedBoxes(THREE, torsos, new THREE.BoxGeometry(1, 1, 1), material);
  torsoMesh.name = 'audienceTorsos';
  // 머리는 지름 1짜리 공을 상자 크기만큼 늘려 타원체로 그린다
  const headMesh = instancedBoxes(THREE, heads, new THREE.SphereGeometry(0.5, 10, 8), material);
  headMesh.name = 'audienceHeads';
  group.add(torsoMesh, headMesh);
  group.userData = { seatCodes };
  return group;
}

/** 카메라를 좌석의 눈 위치에 두고 장소의 기준점(무대 중심 등)을 보게 한다. 두 자리 비교에는 같은 fov를 쓴다 */
export function setCameraToSeat(camera, venue, seatOrCode, { fov } = {}) {
  const seat = typeof seatOrCode === 'string' ? venue.getSeat(seatOrCode) : seatOrCode;
  if (!seat) throw new Error(`좌석 '${seatOrCode}'을 찾을 수 없어요.`);
  const t = venue.focus.target;
  camera.fov = fov ?? venue.settings.fov;
  camera.near = 0.1;
  camera.far = 3000;
  camera.up.set(0, 1, 0);
  camera.position.set(seat.eye.x, seat.eye.y, seat.eye.z);
  camera.lookAt(t.x, t.y, t.z);
  camera.updateProjectionMatrix();
  return seat;
}

/** 레이캐스터로 클릭한 좌석을 찾는다 */
export function pickSeat(raycaster, group, venue) {
  const meshes = (group.userData.pickMeshes ?? [group.userData.seatMesh, group.userData.backMesh]).filter(Boolean);
  if (!meshes.length) return null;
  const hit = raycaster.intersectObjects(meshes, false)[0];
  if (!hit || hit.instanceId == null) return null;
  // 일부 좌석만 담은 인스턴스(실사 화면의 가까운 의자)는 userData.seatIndex로 좌석 번호를 찾는다
  const map = hit.object?.userData?.seatIndex;
  const index = map ? map[hit.instanceId] : hit.instanceId;
  return venue.seats[index] ?? null;
}

/** 전체를 내려다보는 카메라 위치(시작 화면용) */
export function overviewPose(venue) {
  const { minX, maxX, minZ, maxZ, maxY } = venue.bounds;
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const size = Math.max(maxX - minX, maxZ - minZ);
  const indoorFront = venue.focus.type === 'proscenium' || venue.focus.type === 'screen';
  if (indoorFront) {
    return {
      position: { x: cx + size * 0.55, y: maxY + size * 0.55, z: maxZ + size * 0.5 },
      target: { x: cx, y: 0, z: (minZ + maxZ) / 2 - size * 0.15 },
    };
  }
  return {
    position: { x: cx + size * 0.45, y: maxY + size * 0.42, z: cz + size * 0.68 },
    target: { x: cx, y: 0, z: cz },
  };
}

export function addDefaultLights(THREE, scene) {
  const hemi = new THREE.HemisphereLight(0xffffff, 0x7a746c, 1.6);
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(40, 80, 30);
  scene.add(hemi, sun);
  return { hemi, sun };
}
