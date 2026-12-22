// 좌석 위치(2D)와 3D 객석은 좌석 생성기(seatview-generator의 src/)가 만든다.
// 생성기는 src/seatview/ 에 폴더째 복사해 두고, 이 파일만 그 안의 코드를 부른다.
// 생성기가 저장소에 없으면 배치도와 3D는 그릴 수 없고, 화면은 그 사실을 안내한다.
import { USE_MOCK } from '@/api/http';
import { seatsBehindStage } from './stageRules';

// 폴더가 없어도 빌드가 깨지지 않도록 glob으로 찾는다.
const generatorModules = import.meta.glob('../seatview/index.js');
const sceneModules = import.meta.glob('../seatview/three/scene.js');
const realisticModules = import.meta.glob('../seatview/three/realistic.js');
const loadGenerator = generatorModules['../seatview/index.js'] ?? null;
const loadSceneKit = sceneModules['../seatview/three/scene.js'] ?? null;
const loadRealisticKit = realisticModules['../seatview/three/realistic.js'] ?? null;

export const hasGenerator = Boolean(loadGenerator);
export const has3dKit = Boolean(loadGenerator && loadSceneKit);

/**
 * 공식 3D에는 면적이 0인 삼각형 때문에 법선(면이 향하는 방향)이 0인 점이 섞여 있다(KSPO DOME 약 1만 5천 개).
 * 그 점은 조명 계산에서 "숫자가 아님"이 되고, 멈춘 뒤 빛 번짐(블룸)을 넣을 때 주변으로 퍼져 큰 검은 사각형이 된다.
 * 불러올 때 위쪽을 향하게 바로잡는다.
 */
function repairNormals(root) {
  const seen = new Set();
  root.traverse((node) => {
    const normal = node.geometry?.getAttribute?.('normal');
    if (!normal || seen.has(normal)) return;
    seen.add(normal);
    let fixed = 0;
    for (let i = 0; i < normal.count; i += 1) {
      const x = normal.getX(i), y = normal.getY(i), z = normal.getZ(i);
      // 길이가 0에 가깝거나 숫자가 아니면 고친다
      if (!(x * x + y * y + z * z > 0.01)) {
        normal.setXYZ(i, 0, 1, 0);
        fixed += 1;
      }
    }
    if (fixed) normal.needsUpdate = true;
  });
}

/**
 * 실사 화면용 공식 3D(건물 + 의자). 설정 JSON 옆의 같은 이름 .env.glb 파일이다.
 * (예: /venues/woori-art-hall.json → /venues/woori-art-hall.env.glb)
 * 파일이 없거나 못 읽으면 null을 돌려주고, 화면은 생성기 형상에 실사 질감만 입혀 그린다.
 */
async function loadEnvironment(modelUrl) {
  const url = modelUrl.replace(/\.json$/, '.env.glb');
  try {
    const head = await fetch(url, { method: 'HEAD' });
    if (!head.ok || (head.headers.get('content-type') || '').includes('text/html')) return null;
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/libs/meshopt_decoder.module.js'),
    ]);
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
    repairNormals(gltf.scene);
    return gltf.scene;
  } catch (error) {
    console.warn('공식 3D를 읽지 못해 생성기 형상으로 그려요.', error);
    return null;
  }
}

/**
 * 실사 화면의 관객·출연자 모델. 설정 JSON과 같은 폴더의 people.glb 하나를 모든 장소가 같이 쓴다.
 * 없거나 못 읽으면 null을 돌려주고, 화면은 생성기가 코드로 빚은 사람 모양으로 그린다.
 */
let peoplePromise = null;
function loadPeople(modelUrl) {
  const url = modelUrl.replace(/[^/]*$/, 'people.glb');
  peoplePromise ??= (async () => {
    try {
      const head = await fetch(url, { method: 'HEAD' });
      if (!head.ok || (head.headers.get('content-type') || '').includes('text/html')) return null;
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
      return (await new GLTFLoader().loadAsync(url)).scene;
    } catch (error) {
      console.warn('사람 모델을 읽지 못해 기본 사람 모양으로 그려요.', error);
      return null;
    }
  })();
  return peoplePromise;
}

/** 실사 화면 후처리(구석 음영·빛 번짐)에 쓰는 three 부가 모듈. 못 읽으면 null이고 후처리 없이 그린다 */
async function loadPostAddons() {
  try {
    const [a, b, c, d, e, f] = await Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'),
      import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/GTAOPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'),
      import('three/addons/postprocessing/OutputPass.js'),
      import('three/addons/postprocessing/ShaderPass.js'),
    ]);
    return {
      EffectComposer: a.EffectComposer, RenderPass: b.RenderPass, GTAOPass: c.GTAOPass,
      UnrealBloomPass: d.UnrealBloomPass, OutputPass: e.OutputPass, ShaderPass: f.ShaderPass,
    };
  } catch (error) {
    console.warn('후처리 모듈을 읽지 못해 후처리 없이 그려요.', error);
    return null;
  }
}

const cache = new Map();

/**
 * 2D 배치도 좌표(0~1, 판은 가로 4 : 세로 3).
 * - 생성기의 seat.map은 실제 평면도라 2층(발코니)이 1층 뒤쪽 위에 겹친다. 배치도에서는 2층을 1층 아래로 내려 따로 보여 준다.
 * - 객석은 세로(무대에서 뒤쪽)로 길어서 그대로 줄이면 좌석이 겹친다. 그래서 세로만 눌러 판을 채우되,
 *   열 간격이 좌석 간격의 1.1배보다 좁아지지 않게 한다. 좌석이 판 너비를 최대한 쓰게 되어 옆 좌석과도 안 겹친다.
 */
function seatMapLayout(generated, { planeAspect = 4 / 3, margin = 0.04, floorGap = 0.05, minRowRatio = 1.1 } = {}) {
  // 무대 뒷벽보다 뒤에 있는 자리는 배치도에 넣지 않는다(벽 뒷면만 보여서 팔지 않는 자리)
  const behindStage = seatsBehindStage(generated);
  const seats = behindStage.size ? generated.seats.filter((seat) => !behindStage.has(seat.seatCode)) : generated.seats;
  // 2층을 아래로 내려 따로 보여 주는 것은 무대를 한쪽에서 보는 극장·영화관만이다. 체육관·경기장은 2층이 1층을 둘러싸므로 평면 그대로 둔다
  const stacked = ['proscenium', 'screen'].includes(generated.focus?.type);
  const upper = stacked ? seats.filter((seat) => seat.floor === '2F') : [];
  const lower = stacked ? seats.filter((seat) => seat.floor !== '2F') : seats;
  const lowerBottom = lower.length ? Math.max(...lower.map((seat) => seat.map.y)) : 0;
  const upperTop = upper.length ? Math.min(...upper.map((seat) => seat.map.y)) : 0;
  const points = seats.map((seat) => ({
    seat,
    x: seat.map.x,
    y: stacked && seat.floor === '2F' && lower.length ? seat.map.y - upperTop + lowerBottom + floorGap : seat.map.y,
  }));

  // 같은 열 이웃 좌석 사이(좌석 간격)와 열 사이(열 간격)의 중앙값. 단위는 seat.map과 같다
  const median = (values) => (values.length ? [...values].sort((p, q) => p - q)[Math.floor(values.length / 2)] : 0);
  const rows = new Map();
  for (const p of points) {
    if (p.seat.kind === 'wheelchair') continue;
    const key = `${p.seat.floor}-${p.seat.section}-${p.seat.row}`;
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push(p);
  }
  const pitches = [];
  for (const row of rows.values()) {
    row.sort((p, q) => p.seat.number - q.seat.number);
    for (let i = 1; i < row.length; i += 1) {
      if (row[i].seat.number - row[i - 1].seat.number === 1) pitches.push(Math.hypot(row[i].x - row[i - 1].x, row[i].y - row[i - 1].y));
    }
  }
  const mapSize = generated.mapFrame?.size || 1;
  const seatPitch = median(pitches);
  const rowPitch = median(seats.map((seat) => seat.rowDepth).filter(Boolean)) / mapSize;

  // 객석이 둘러싼 곳은 무대·경기장 가운데도 판 안에 들어오게 한다(한쪽 스탠드를 비운 공연 배치에서 무대가 판 밖으로 나가지 않게)
  const focusAt = stacked ? null : focusPoint(generated);
  const xs = points.map((p) => p.x).concat(focusAt ? [focusAt.x] : []);
  const ys = points.map((p) => p.y).concat(focusAt ? [focusAt.y] : []);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;
  // 세로 압축: 판 비율에 맞추는 값과, 열이 붙지 않는 최소값 중 큰 것(1보다 크게 늘리지는 않는다)
  const fit = spanX / planeAspect / spanY;
  const floorK = rowPitch > 0 && seatPitch > 0 ? (minRowRatio * seatPitch) / rowPitch : 0;
  const squash = Math.min(1, Math.max(fit, floorK));

  // 판의 가로를 planeAspect, 세로를 1로 놓고 같은 배율로 맞춘다
  const scale = Math.min((planeAspect * (1 - 2 * margin)) / spanX, (1 - 2 * margin) / (spanY * squash));
  const offsetX = (planeAspect - spanX * scale) / 2;
  const offsetY = (1 - spanY * squash * scale) / 2;
  const project = (x, y) => ({ x: (offsetX + (x - minX) * scale) / planeAspect, y: offsetY + (y - minY) * squash * scale });
  const layout = points.map(({ seat, x, y }) => ({
    seatCode: seat.seatCode,
    ...project(x, y),
    kind: seat.kind === 'wheelchair' ? 'WHEELCHAIR' : 'NORMAL',
    rowIndex: seat.rowIndex ?? 0, // 구역 안에서 앞에서 몇 번째 열인지(구역 평면도의 테두리를 그릴 때 쓴다)
  }));
  // 경기장·코트·무대의 윤곽(평면도 바탕). 층을 위아래로 나눠 그리는 극장은 쓰지 않는다
  const mapShapes = stacked
    ? []
    : (generated.focus?.mapShapes ?? []).map((shape) => ({
        material: shape.material,
        open: Boolean(shape.open),
        points: shape.points.map(([wx, wz]) => {
          const m = generated.toMap(wx, wz);
          return project(m.x, m.y);
        }),
      }));
  return { layout, mapShapes, mapFocus: focusAt ? { label: focusLabel(generated), ...project(focusAt.x, focusAt.y) } : null };
}

/** 무대(없으면 경기장 가운데)의 평면 위치. 생성기의 seat.map과 같은 좌표 */
function focusPoint(generated) {
  const stage = (generated.focus?.primitives ?? []).find((p) => p.material === 'stage');
  return generated.toMap?.(stage?.center.x ?? 0, stage?.center.z ?? 0) ?? null;
}

/** 관객이 바라보는 것의 이름 */
function focusLabel(generated) {
  const type = generated.focus?.type;
  if (type === 'screen') return '스크린';
  if (type === 'diamond' || type === 'pitch') return '그라운드';
  if (type === 'court') return (generated.focus.primitives ?? []).some((p) => p.material === 'stage') ? '무대' : '코트';
  return '무대';
}

/**
 * 장소 하나의 객석을 준비한다.
 * @returns {{ layout: {seatCode, x, y, kind}[] | null, mapFocus: {label, x, y} | null, focusLabel: string, generated: object | null, sceneKit: object | null,
 *             realisticKit: object | null, environment: object | null, people: object | null, postAddons: object | null }}
 *   layout 2D 배치도 좌표(0~1), generated 생성기의 장소 객체(3D용), sceneKit three/scene.js 모듈,
 *   realisticKit three/realistic.js 모듈, environment 공식 3D(실사 화면용)
 */
export function loadVenue({ modelUrl, layout }) {
  const key = `${modelUrl}|${layout ?? ''}`;
  if (!cache.has(key)) cache.set(key, build({ modelUrl, layout }));
  return cache.get(key);
}

async function build({ modelUrl, layout }) {
  if (loadGenerator) {
    const { generateVenue } = await loadGenerator();
    const config = await fetch(modelUrl).then((r) => {
      if (!r.ok) throw new Error(`장소 설정 파일을 읽지 못했어요: ${modelUrl}`);
      return r.json();
    });
    // 공연 상세 응답에 layout이 없으면 설정의 기본 배치(우리금융아트홀은 forestage)를 쓴다.
    const generated = generateVenue(config, layout ? { layout } : undefined);
    const [sceneKit, realisticKit, environment, people, postAddons] = await Promise.all([
      loadSceneKit ? loadSceneKit() : null,
      loadRealisticKit ? loadRealisticKit() : null,
      loadRealisticKit ? loadEnvironment(modelUrl) : null,
      loadRealisticKit ? loadPeople(modelUrl) : null,
      loadRealisticKit ? loadPostAddons() : null,
    ]);
    const { layout: seatLayout, mapFocus, mapShapes } = seatMapLayout(generated);
    return {
      layout: seatLayout,
      mapShapes,
      mapFocus,                             // 배치도에 무대·경기장 위치를 표시할 점(극장·영화관은 null)
      focusLabel: focusLabel(generated),    // '무대' | '스크린' | '코트' | '그라운드'
      generated,
      sceneKit,
      realisticKit,   // 실사 화면(three/realistic.js). 없으면 기본 화면
      environment,    // 공식 3D(GLTF scene). 없으면 null
      people,         // 사람 모델(GLTF scene). 없으면 null
      postAddons,     // 후처리용 three 부가 모듈. 없으면 null
    };
  }
  if (USE_MOCK) {
    // 고정 응답 모드에서만 쓰는 가짜 배치. 실제 서비스 경로에서는 쓰지 않는다.
    const { MOCK_LAYOUT } = await import('@/api/mock/venue');
    return { layout: MOCK_LAYOUT, generated: null, sceneKit: null };
  }
  return { layout: null, generated: null, sceneKit: null };
}
