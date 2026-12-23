// 실사 화면 후처리: 구석·틈의 음영(AO), 밝은 조명의 빛 번짐, 가장자리 어둡게(비네트), 필름 입자.
// 단색 면이 많은 3D가 "네모나고 딱딱해" 보이는 가장 큰 까닭은 면과 면이 만나는 곳에 그늘이 없어서다. 그 그늘을 AO가 만든다.
//
// three/addons는 앱 쪽에서 불러 넘긴다(이 파일은 three를 직접 import하지 않는다).
//   import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
//   import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
//   import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
//   import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
//   import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
//   import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
//   const fx = createRealisticComposer(THREE, { EffectComposer, RenderPass, GTAOPass, UnrealBloomPass, OutputPass, ShaderPass }, renderer, scene, camera);
//   fx.setSize(w, h);   // renderer.setSize 다음에
//   fx.render();        // renderer.render(scene, camera) 대신

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, vignette: { value: 0.35 }, grain: { value: 0.035 }, seed: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float vignette; uniform float grain; uniform float seed; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float d = length((vUv - 0.5) * vec2(1.0, 0.85));
      c.rgb *= 1.0 - vignette * smoothstep(0.3, 0.8, d);
      float n = fract(sin(dot(gl_FragCoord.xy + seed, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      c.rgb += n * grain * (0.4 + 0.6 * (1.0 - dot(c.rgb, vec3(0.333)))); // 어두운 곳에 입자가 더 보인다
      gl_FragColor = c;
    }`,
};

/**
 * @param addons  { EffectComposer, RenderPass, GTAOPass, UnrealBloomPass, OutputPass, ShaderPass } (GTAOPass·UnrealBloomPass·ShaderPass는 없어도 됨)
 * @param options { ao: 음영 세기(기본 1, 0이면 끔), aoRadius: 음영 반경 m(기본 0.55), bloom: 빛 번짐 세기(기본 0.22), vignette(기본 0.35), grain(기본 0.035), samples: MSAA(기본 4) }
 * @returns { render(), setSize(w, h), dispose(), composer, passes }
 *   userData.noAO = true인 물체(빛줄기 같은 반투명)는 음영 계산에서 뺀다.
 */
export function createRealisticComposer(THREE, addons, renderer, scene, camera, options = {}) {
  const { EffectComposer, RenderPass, GTAOPass, UnrealBloomPass, OutputPass, ShaderPass } = addons;
  const { ao = 1, aoRadius = 0.55, bloom = 0.22, vignette = 0.35, grain = 0.035, samples = 4 } = options;
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  // 밝기 1을 넘는 값을 간직하려고 반정밀 실수 버퍼를 쓴다(빛 번짐·톤 매핑에 필요). MSAA로 계단을 줄인다
  const target = new THREE.WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), { type: THREE.HalfFloatType, samples });
  const composer = new EffectComposer(renderer, target);
  const passes = {};
  composer.addPass((passes.render = new RenderPass(scene, camera)));
  if (GTAOPass && ao > 0) {
    const p = (passes.ao = new GTAOPass(scene, camera, size.x, size.y));
    p.blendIntensity = ao;
    p.updateGtaoMaterial({ radius: aoRadius, distanceExponent: 1.4, thickness: 1.2, scale: 1.15, samples: 16, screenSpaceRadius: false });
    p.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    // 반투명한 것(빛줄기)은 깊이·노멀 그림에서 뺀다. 넣으면 허공에 그늘이 진다
    const hide = p.overrideVisibility.bind(p);
    p.overrideVisibility = function () {
      hide();
      scene.traverse((o) => { if (o.userData?.noAO) o.visible = false; });
    };
    composer.addPass(p);
  }
  if (UnrealBloomPass && bloom > 0) composer.addPass((passes.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), bloom, 0.55, 1.0)));
  composer.addPass((passes.output = new OutputPass())); // 톤 매핑 + sRGB(렌더러의 toneMapping·노출 값을 쓴다)
  if (ShaderPass && (vignette > 0 || grain > 0)) {
    const p = (passes.grade = new ShaderPass(GradeShader));
    p.uniforms.vignette.value = vignette;
    p.uniforms.grain.value = grain;
    composer.addPass(p);
  }
  return {
    composer,
    passes,
    render() { composer.render(); },
    /** 그리기 버퍼 크기(픽셀)로 맞춘다. 화면 크기(CSS px)와 pixelRatio를 넘기면 곱해서 쓴다 */
    setSize(w, h, pixelRatio = renderer.getPixelRatio()) { composer.setSize(Math.max(1, Math.round(w * pixelRatio)), Math.max(1, Math.round(h * pixelRatio))); },
    dispose() { composer.dispose(); target.dispose(); },
  };
}
