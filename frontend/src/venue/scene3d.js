// three.js 화면 하나. 객석과 카메라 위치는 좌석 생성기(src/seatview/three/)가 만든다.
// 실사 화면(realistic.js)이 있으면 공식 3D 건물·의자, 벨벳 질감, 무대 조명, 사람 모양 관객으로 그리고,
// 없으면 기본 화면(scene.js, 상자 의자)으로 그린다.
import * as THREE from 'three';

const rad = (deg) => (deg * Math.PI) / 180;
const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);

const REALISTIC_SEAT_LIMIT = 4000;

/**
 * 공식 3D 건물에는 코트 선과 공연 무대가 없다. 설정이 만든 상자(코트·선·무대·화면)를 건물 바닥 위에 얹는다.
 * 극장은 건물에 무대가 있어서 쓰지 않는다.
 */
function focusOverlay(generated) {
  const look = { court: [0x2f6f8f, 0.6, 0], courtLine: [0xf5f5ef, 0.6, 0], stage: [0x50535c, 0.85, 0], screen: [0x0c0d10, 0.5, 0x22324f] };
  const group = new THREE.Group();
  for (const p of generated.focus?.primitives ?? []) {
    const spec = p.kind === 'box' ? look[p.material] : null;
    if (!spec) continue;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(p.size.x, p.size.y, p.size.z),
      new THREE.MeshStandardMaterial({ color: spec[0], roughness: spec[1], emissive: spec[2] }),
    );
    // 얇은 판(코트·선)은 건물 바닥과 겹쳐 깜빡이지 않게 3cm 띄운다
    mesh.position.set(p.center.x, p.center.y + (p.size.y < 0.1 ? 0.03 : 0), p.center.z);
    mesh.rotation.y = p.rotY ?? 0;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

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
/**
 * 조명 계산이 깨진 픽셀(숫자가 아닌 값·무한대)을 검은 점 하나로 바꾸는 단계.
 * 그대로 두면 빛 번짐(블룸)이 그 값을 주변으로 퍼뜨려 화면에 큰 검은 사각형이 생긴다.
 * 그래픽 카드에 따라 생기기도 하고 안 생기기도 해서, 빛 번짐 바로 앞에서 항상 걸러 낸다.
 */
const SanitizeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      bool bad = isnan(c.r) || isnan(c.g) || isnan(c.b) || isinf(c.r) || isinf(c.g) || isinf(c.b);
      vec3 rgb = bad ? vec3(0.0) : clamp(c.rgb, 0.0, 64.0);
      gl_FragColor = vec4(rgb, 1.0);
    }`,
};

export function addSanitizePass(fx, addons) {
  const { ShaderPass } = addons;
  const composer = fx?.composer;
  if (!ShaderPass || !composer) return;
  const before = fx.passes?.bloom ?? fx.passes?.output;
  const index = composer.passes.indexOf(before);
  if (index < 0) return;
  composer.insertPass(new ShaderPass(SanitizeShader), index);
}

export function createSeatScene({ canvas, venue, seatCode }) {
  const { generated, sceneKit, realisticKit, environment, people, postAddons } = venue;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 500);

  // 무대를 한쪽에서 보는 극장·영화관은 공연 조명(객석이 어둡다), 체육관·경기장은 객석까지 밝은 조명
  const indoorShow = ['proscenium', 'screen'].includes(generated.focus?.type);
  // 공식 3D가 없는 큰 경기장은 의자를 하나하나 자세히 그리면 삼각형이 수백만 개라 기본 화면으로 그린다
  const realistic = realisticKit && (environment || generated.seats.length <= REALISTIC_SEAT_LIMIT) ? realisticKit : null;
  let venueObject;
  if (realistic) {
    scene.background = new THREE.Color(0x07070a);
    // 조명·톤 매핑·그림자도 여기서 설정된다. 카메라 둘레 의자만 자세히 그리는 처리도 scene에 걸린다
    venueObject = realistic.buildRealisticVenue(THREE, generated, { renderer, scene, environment, people, lighting: indoorShow ? 'show' : 'house' });
    if (venueObject.userData.source === 'official' && !indoorShow) scene.add(focusOverlay(generated));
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

  // 실사 화면은 구석 음영·빛 번짐 후처리를 거쳐 그린다. 기기가 지원하지 않으면 그대로 그린다
  let fx = null;
  if (realistic?.createRealisticComposer && postAddons) {
    try {
      fx = realistic.createRealisticComposer(THREE, postAddons, renderer, scene, camera);
      addSanitizePass(fx, postAddons);
    } catch (error) {
      console.warn('후처리를 쓸 수 없어 그대로 그려요.', error);
    }
  }

  // 객석은 움직이지 않으므로 그림자는 내용이 바뀔 때만 다시 그린다(관객을 켜고 끌 때).
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  let frame = 0;
  let settle = 0;
  let disposed = false;

  /** 제대로 그리기: 후처리까지 */
  function render() {
    if (disposed) return;
    cancelAnimationFrame(frame);
    clearTimeout(settle);
    frame = 0;
    if (fx) fx.render();
    else renderer.render(scene, camera);
  }

  /**
   * 돌리는 동안 그리기. 포인터 이동은 화면 주사율보다 자주 오므로 한 프레임에 한 번만 그리고,
   * 무거운 후처리는 건너뛴다. 손을 멈추면 후처리까지 다시 그린다.
   */
  function renderWhileMoving() {
    if (disposed) return;
    clearTimeout(settle);
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (disposed) return;
      renderer.render(scene, camera);
      // 느린 기기에서 돌리는 도중에 무거운 그리기가 끼어들지 않도록, 그린 뒤부터 잰다
      clearTimeout(settle);
      settle = setTimeout(render, 180);
    });
  }

  return {
    /** yaw: +가 오른쪽, pitch: +가 위 (도) */
    setLook(yawDeg, pitchDeg) {
      const yaw = new THREE.Quaternion().setFromAxisAngle(UP, rad(-yawDeg));
      const pitch = new THREE.Quaternion().setFromAxisAngle(RIGHT, rad(pitchDeg));
      camera.quaternion.copy(yaw).multiply(baseQuaternion).multiply(pitch);
      renderWhileMoving();
    },
    /** 다른 자리에 관객을 앉힌다. exclude: 비워 둘 좌석 코드(보고 있는 자리들) */
    setAudience(visible, exclude) {
      if (audience) {
        scene.remove(audience);
        disposeObject(audience);
        audience = null;
      }
      if (visible) {
        audience = realistic
          ? realistic.buildRealisticAudience(THREE, generated, { exclude, people })
          : sceneKit.buildAudience(THREE, generated, { exclude });
        scene.add(audience);
      }
      renderer.shadowMap.needsUpdate = true;
      render();
    },
    resize(width, height) {
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      fx?.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      render();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      clearTimeout(settle);
      if (audience) disposeObject(audience);
      // 화면마다 WebGL을 따로 쓰므로, 문맥을 놓으면 이 화면의 GPU 자원이 한 번에 풀린다.
      // 공식 3D 원본(건물 형상·재질)은 다른 화면이 같이 쓰기 때문에 직접 지우지 않는다.
      fx?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
