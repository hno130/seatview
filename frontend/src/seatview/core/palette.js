// 재질 이름 → 색. three.js 렌더러와 간이 렌더러가 같은 색을 쓴다.
// 장소 설정의 settings.colors 로 일부만 덮어쓸 수 있다(예: 경기장 좌석을 파란색으로).

export const PALETTE = {
  floor: '#cdc7bd',
  stage: '#4a3f36',
  wall: '#2c2e35',
  backwall: '#22232a',
  roomwall: '#3b3335',
  hallwall: '#3d3537',
  ceiling: '#26272c',
  hallfloor: '#4b4142',
  screen: '#eef1f5',
  riser: '#8e8a84',
  seat: '#b3343d',
  parapet: '#6b6762',
  rail: '#3a3836',
  slab: '#76716b',
  grass: '#3d8648',
  grassStripe: '#489552',
  line: '#f5f5ef',
  courtLine: '#f5f5ef',
  court: '#c7915a',
  dirt: '#b27b4c',
  base: '#ffffff',
  fence: '#2d5a3c',
  pole: '#f0c02e',
  goal: '#ffffff',
  figure: '#e8742f',
  obstacle: '#55524e',
  audience: '#4d5563',
};

export const colorFor = (material, overrides = {}) => overrides[material] || PALETTE[material] || '#999999';
