// three.js 화면 하나. 객석과 카메라 위치는 좌석 생성기(src/seatview/three/scene.js)가 만든다.
//
// 주의: 이 파일은 생성기가 저장소에 없는 상태에서 지시서의 사용 예시만 보고 썼다.
// buildVenueObject, addDefaultLights의 인자는 service-kit/README.md로 확인해야 한다.
// TODO(생성기 확인): 생성기를 넣은 뒤 실제로 그려지는지 확인한다.
import * as THREE from 'three';

const rad = (deg) => (deg * Math.PI) / 180;
const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);

function disposeObject(object) {
  object.traverse((child) => {
    child.geometry?.dispose();
    const materials = Array.isArray(child.material) ? child.material : child.material ? [child.material] : [];
    for (const material of materials) {
      for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
      material.dispose();
    }
  });
}

/**
 * @param canvas 그릴 캔버스
 * @param venue  loadVenue()의 결과 ({ generated, sceneKit })
 * @param seatCode 눈 위치가 될 좌석
 */
export function createSeatScene({ canvas, venue, seatCode }) {
  const { generated, sceneKit } = venue;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x24252b);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 500);

  sceneKit.addDefaultLights(THREE, scene);
  // 실사 질감은 아직 정해지지 않았다. 지금은 생성기의 기본 색으로 그린다.
  const venueObject = sceneKit.buildVenueObject(THREE, generated);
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
        audience = sceneKit.buildAudience(THREE, generated, { exclude });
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
      disposeObject(scene);
      renderer.dispose();
    },
  };
}
