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
 * 2D 배치도 좌표(0~1). 생성기의 seat.map은 실제 평면도라 2층(발코니)이 1층 뒤쪽 위에 겹친다.
 * 배치도에서는 2층을 1층 아래로 내려 따로 보여 주고, 좌석이 판(가로 4 : 세로 3)을 가득 채우게 늘린다(가로세로 비율은 유지).
 */
function seatMapLayout(seats, { planeAspect = 4 / 3, margin = 0.04, floorGap = 0.05 } = {}) {
  const upper = seats.filter((seat) => seat.floor === '2F');
  const lower = seats.filter((seat) => seat.floor !== '2F');
  const lowerBottom = lower.length ? Math.max(...lower.map((seat) => seat.map.y)) : 0;
  const upperTop = upper.length ? Math.min(...upper.map((seat) => seat.map.y)) : 0;
  const points = seats.map((seat) => ({
    seat,
    x: seat.map.x,
    y: seat.floor === '2F' && lower.length ? seat.map.y - upperTop + lowerBottom + floorGap : seat.map.y,
  }));
  const minX = Math.min(...points.map((p) => p.x));
  const maxX = Math.max(...points.map((p) => p.x));
  const minY = Math.min(...points.map((p) => p.y));
  const maxY = Math.max(...points.map((p) => p.y));
  // 판의 가로를 planeAspect, 세로를 1로 놓고 같은 배율로 맞춘다
  const scale = Math.min((planeAspect * (1 - 2 * margin)) / (maxX - minX || 1), (1 - 2 * margin) / (maxY - minY || 1));
  const offsetX = (planeAspect - (maxX - minX) * scale) / 2;
  const offsetY = (1 - (maxY - minY) * scale) / 2;
  return points.map(({ seat, x, y }) => ({
    seatCode: seat.seatCode,
    x: (offsetX + (x - minX) * scale) / planeAspect,
    y: offsetY + (y - minY) * scale,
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
      layout: seatMapLayout(generated.seats),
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
