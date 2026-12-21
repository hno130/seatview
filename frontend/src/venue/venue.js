// 좌석 위치(2D)와 3D 객석은 좌석 생성기(seatview-generator의 src/)가 만든다.
// 생성기는 src/seatview/ 에 폴더째 복사해 두고, 이 파일만 그 안의 코드를 부른다.
// 생성기가 저장소에 없으면 배치도와 3D는 그릴 수 없고, 화면은 그 사실을 안내한다.
import { USE_MOCK } from '@/api/http';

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
    return gltf.scene;
  } catch (error) {
    console.warn('공식 3D를 읽지 못해 생성기 형상으로 그려요.', error);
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
  const seats = generated.seats;
  const upper = seats.filter((seat) => seat.floor === '2F');
  const lower = seats.filter((seat) => seat.floor !== '2F');
  const lowerBottom = lower.length ? Math.max(...lower.map((seat) => seat.map.y)) : 0;
  const upperTop = upper.length ? Math.min(...upper.map((seat) => seat.map.y)) : 0;
  const points = seats.map((seat) => ({
    seat,
    x: seat.map.x,
    y: seat.floor === '2F' && lower.length ? seat.map.y - upperTop + lowerBottom + floorGap : seat.map.y,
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

  const minX = Math.min(...points.map((p) => p.x));
  const maxX = Math.max(...points.map((p) => p.x));
  const minY = Math.min(...points.map((p) => p.y));
  const maxY = Math.max(...points.map((p) => p.y));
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
  return points.map(({ seat, x, y }) => ({
    seatCode: seat.seatCode,
    x: (offsetX + (x - minX) * scale) / planeAspect,
    y: offsetY + (y - minY) * squash * scale,
    kind: seat.kind === 'wheelchair' ? 'WHEELCHAIR' : 'NORMAL',
  }));
}

/**
 * 장소 하나의 객석을 준비한다.
 * @returns {{ layout: {seatCode, x, y, kind}[] | null, generated: object | null, sceneKit: object | null,
 *             realisticKit: object | null, environment: object | null }}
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
    const [sceneKit, realisticKit, environment] = await Promise.all([
      loadSceneKit ? loadSceneKit() : null,
      loadRealisticKit ? loadRealisticKit() : null,
      loadRealisticKit ? loadEnvironment(modelUrl) : null,
    ]);
    return {
      layout: seatMapLayout(generated),
      generated,
      sceneKit,
      realisticKit,   // 실사 화면(three/realistic.js). 없으면 기본 화면
      environment,    // 공식 3D(GLTF scene). 없으면 null
    };
  }
  if (USE_MOCK) {
    // 고정 응답 모드에서만 쓰는 가짜 배치. 실제 서비스 경로에서는 쓰지 않는다.
    const { MOCK_LAYOUT } = await import('@/api/mock/venue');
    return { layout: MOCK_LAYOUT, generated: null, sceneKit: null };
  }
  return { layout: null, generated: null, sceneKit: null };
}
