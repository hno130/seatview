// three.js 화면 하나. 객석과 카메라 위치는 좌석 생성기(src/seatview/three/)가 만든다.
// 실사 화면(realistic.js)이 있으면 공식 3D 건물·의자, 벨벳 질감, 무대 조명, 사람 모양 관객으로 그리고,
// 없으면 기본 화면(scene.js, 상자 의자)으로 그린다.
import * as THREE from 'three';

const rad = (deg) => (deg * Math.PI) / 180;
const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);

/** 관객처럼 이 화면이 혼자 쓰는 것을 지운다 */
function disposeObject(object) {
  object.traverse((child) => {
    if (child.isInstancedMesh) child.dispose();
    child.geometry?.dispose();
    const materials = Array.isArray(child.material) ? child.material : child.material ? [child.material] : [];
    materials.forEach((m) => m.dispose());
  });
}

/**
 * @param canvas 그릴 캔버스
 * @param venue  loadVenue()의 결과 ({ generated, sceneKit, realisticKit, environment })
 * @param seatCode 눈 위치가 될 좌석
 */
export function createSeatScene({ canvas, venue, seatCode }) {
  const { generated, sceneKit, realisticKit, environment } = venue;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 500);

  let venueObject;
  if (realisticKit) {
    scene.background = new THREE.Color(0x07070a);
    // 조명·톤 매핑·그림자도 여기서 설정된다. 카메라 둘레 의자만 자세히 그리는 처리도 scene에 걸린다
    venueObject = realisticKit.buildRealisticVenue(THREE, generated, { renderer, scene, environment, lighting: 'show' });
  } else {
    scene.background = new THREE.Color(0x24252b);
    sceneKit.addDefaultLights(THREE, scene);
    venueObject = sceneKit.buildVenueObject(THREE, generated);
  }
  scene.add(venueObject);

  // 눈 위치는 그 자리에 고정하고, 드래그는 이 기준 방향에서 각도만 더한다.
  sceneKit.setCameraToSeat(camera, generated, seatCode);
  const baseQuaternion = camera.quaternion.clone();
  let audience = null;

  function render() {
    renderer.render(scene, camera);
  }

  return {
    /** yaw: +가 오른쪽, pitch: +가 위 (도) */
    setLook(yawDeg, pitchDeg) {
      const yaw = new THREE.Quaternion().setFromAxisAngle(UP, rad(-yawDeg));
      const pitch = new THREE.Quaternion().setFromAxisAngle(RIGHT, rad(pitchDeg));
      camera.quaternion.copy(yaw).multiply(baseQuaternion).multiply(pitch);
      render();
    },
    /** 다른 자리에 관객을 앉힌다. exclude: 비워 둘 좌석 코드(보고 있는 자리들) */
    setAudience(visible, exclude) {
      if (audience) {
        scene.remove(audience);
        disposeObject(audience);
        audience = null;
      }
      if (visible) {
        audience = realisticKit
          ? realisticKit.buildRealisticAudience(THREE, generated, { exclude })
          : sceneKit.buildAudience(THREE, generated, { exclude });
        scene.add(audience);
      }
      render();
    },
    resize(width, height) {
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      render();
    },
    dispose() {
      if (audience) disposeObject(audience);
      // 화면마다 WebGL을 따로 쓰므로, 문맥을 놓으면 이 화면의 GPU 자원이 한 번에 풀린다.
      // 공식 3D 원본(건물 형상·재질)은 다른 화면이 같이 쓰기 때문에 직접 지우지 않는다.
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
