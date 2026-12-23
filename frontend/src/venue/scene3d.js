// three.js 화면 하나. 객석과 카메라 위치는 좌석 생성기(src/seatview/three/)가 만든다.
// 실사 화면(realistic.js)이 있으면 공식 3D 건물·의자, 벨벳 질감, 무대 조명, 사람 모양 관객으로 그리고,
// 없으면 기본 화면(scene.js, 상자 의자)으로 그린다.
import * as THREE from 'three';

const rad = (deg) => (deg * Math.PI) / 180;
const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);

const REALISTIC_SEAT_LIMIT = 4000;

// 그리기 배율. 고해상도 화면에서 2배로 그리면 픽셀이 4배라 실사 화면이 버벅인다.
const MAX_PIXEL_RATIO = 1.5;
// 끌어서 돌리는 동안은 이 비율로 낮춰 그리고, 손을 멈추면 선명하게 다시 그린다
const MOVE_PIXEL_SCALE = 0.6;
// 마지막으로 움직이고 이만큼 지나면 후처리까지 넣어 선명하게 그린다
const SETTLE_MS = 250;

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

/**
 * 구석 음영(AO)은 흐릿한 그늘이라 절반 해상도로 계산해도 티가 거의 안 난다. 계산하는 픽셀이 4분의 1로 준다.
 * 합치는 단계는 화면 크기 그대로라 결과는 화면 전체에 늘려서 입힌다.
 */
function halveAmbientOcclusion(fx) {
  const ao = fx?.passes?.ao;
  if (!ao?.setSize) return;
  const setSize = ao.setSize.bind(ao);
  ao.setSize = (w, h) => setSize(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
}

export function createSeatScene({ canvas, venue, seatCode }) {
  const { generated, sceneKit, realisticKit, environment, people, postAddons } = venue;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const fullRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  const moveRatio = Math.max(0.5, fullRatio * MOVE_PIXEL_SCALE);
  renderer.setPixelRatio(fullRatio);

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
      halveAmbientOcclusion(fx);
    } catch (error) {
      console.warn('후처리를 쓸 수 없어 그대로 그려요.', error);
    }
  }

  // 객석은 움직이지 않으므로 그림자는 내용이 바뀔 때만 다시 그린다(관객을 켜고 끌 때).
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  // 후처리 버퍼는 CSS 크기 × 배율 한 번만. (postfx의 setSize에 배율을 넘기면 EffectComposer가 한 번 더 곱해서
  // 125% 화면은 픽셀 약 2.4배, 200% 화면은 16배를 그리고 있었다)
  fx?.composer?.setPixelRatio?.(fullRatio);

  let frame = 0;
  let settle = 0;
  let disposed = false;
  let wantSharp = false;
  let width = 0;
  let height = 0;
  // 셰이더를 백그라운드에서 미리 컴파일한다(첫 화면에서 브라우저가 멈추지 않게). 지원하지 않으면 바로 그린다
  let compiled = typeof renderer.compileAsync !== 'function';
  let compiling = null;
  let markReady;
  const ready = new Promise((resolve) => { markReady = resolve; });

  function setRatio(ratio) {
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
  }

  /**
   * 그리기 예약. 한 프레임에 한 번만 그린다(크기 바꾸기·관객·시선이 한꺼번에 와도 한 번).
   * sharp = true면 후처리까지 선명하게, 아니면 돌리는 중이라 낮은 해상도로 가볍게 그리고 잠시 뒤 선명하게 다시 그린다.
   */
  function schedule(sharp) {
    if (disposed) return;
    if (sharp) wantSharp = true;
    else clearTimeout(settle);
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function draw() {
    frame = 0;
    if (disposed || !width || !height) return;
    if (!compiled) {
      // 혹시 끝났다는 신호가 안 오더라도 8초 뒤에는 그냥 그린다
      compiling ??= Promise.race([Promise.resolve().then(() => renderer.compileAsync(scene, camera)), new Promise((resolve) => setTimeout(resolve, 8000))])
        .catch(() => {})
        .then(() => {
          compiled = true;
          schedule(true);
        });
      return;
    }
    clearTimeout(settle);
    settle = 0;
    if (wantSharp) {
      wantSharp = false;
      setRatio(fullRatio);
      if (fx) fx.render();
      else renderer.render(scene, camera);
      markReady();
    } else {
      setRatio(moveRatio);
      renderer.render(scene, camera);
      // 느린 기기에서 돌리는 도중에 무거운 그리기가 끼어들지 않도록, 그린 뒤부터 잰다
      settle = setTimeout(() => {
        settle = 0;
        schedule(true);
      }, SETTLE_MS);
    }
  }

  return {
    /** 첫 선명한 화면을 그리면 끝나는 약속 */
    ready,
    /** yaw: +가 오른쪽, pitch: +가 위 (도) */
    setLook(yawDeg, pitchDeg) {
      const yaw = new THREE.Quaternion().setFromAxisAngle(UP, rad(-yawDeg));
      const pitch = new THREE.Quaternion().setFromAxisAngle(RIGHT, rad(pitchDeg));
      camera.quaternion.copy(yaw).multiply(baseQuaternion).multiply(pitch);
      schedule(false);
    },
    /** 손을 뗐을 때: 기다리지 않고 바로 선명하게 */
    settleNow() {
      if (!settle) return;
      clearTimeout(settle);
      settle = 0;
      schedule(true);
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
      schedule(true);
    },
    resize(w, h) {
      if (!w || !h) return;
      if (w === width && h === height) return;
      width = w;
      height = h;
      renderer.setSize(width, height, false);
      fx?.setSize(width, height, 1);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      schedule(true);
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      clearTimeout(settle);
      markReady();
      if (audience) disposeObject(audience);
      // 화면마다 WebGL을 따로 쓰므로, 문맥을 놓으면 이 화면의 GPU 자원이 한 번에 풀린다.
      // 공식 3D 원본(건물 형상·재질)은 다른 화면이 같이 쓰기 때문에 직접 지우지 않는다.
      fx?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
