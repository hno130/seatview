// 좌석 위치(2D)와 3D 객석은 좌석 생성기(seatview-generator의 src/)가 만든다.
// 생성기는 src/seatview/ 에 폴더째 복사해 두고, 이 파일만 그 안의 코드를 부른다.
// 생성기가 저장소에 없으면 배치도와 3D는 그릴 수 없고, 화면은 그 사실을 안내한다.
import { USE_MOCK } from '@/api/http';

// 폴더가 없어도 빌드가 깨지지 않도록 glob으로 찾는다.
const generatorModules = import.meta.glob('../seatview/index.js');
const sceneModules = import.meta.glob('../seatview/three/scene.js');
const loadGenerator = generatorModules['../seatview/index.js'] ?? null;
const loadSceneKit = sceneModules['../seatview/three/scene.js'] ?? null;

export const hasGenerator = Boolean(loadGenerator);
export const has3dKit = Boolean(loadGenerator && loadSceneKit);

const cache = new Map();

/**
 * 장소 하나의 객석을 준비한다.
 * @returns {{ layout: {seatCode, x, y, kind}[] | null, generated: object | null, sceneKit: object | null }}
 *   layout 2D 배치도 좌표(0~1), generated 생성기의 장소 객체(3D용), sceneKit three/scene.js 모듈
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
    // TODO(백엔드 확인): 공연 상세 응답에 venue.layout이 없어서 layout이 비어 있다.
    const generated = generateVenue(config, layout ? { layout } : undefined);
    return {
      // TODO(생성기 확인): 좌석 코드 필드 이름(code)은 service-kit/README.md로 확인이 필요하다.
      layout: generated.seats.map((seat) => ({
        seatCode: seat.code ?? seat.seatCode,
        x: seat.map.x,
        y: seat.map.y,
        kind: seat.kind === 'wheelchair' ? 'WHEELCHAIR' : 'NORMAL',
      })),
      generated,
      sceneKit: loadSceneKit ? await loadSceneKit() : null,
    };
  }
  if (USE_MOCK) {
    // 고정 응답 모드에서만 쓰는 가짜 배치. 실제 서비스 경로에서는 쓰지 않는다.
    const { MOCK_LAYOUT } = await import('@/api/mock/venue');
    return { layout: MOCK_LAYOUT, generated: null, sceneKit: null };
  }
  return { layout: null, generated: null, sceneKit: null };
}
