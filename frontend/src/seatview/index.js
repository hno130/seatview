// 생성기 진입점. three.js 없이 쓰는 부분만 모았다.
// three.js 장면이 필요하면 './three/scene.js'를 따로 가져온다.

export { generateVenue, resolveLayout, DEFAULT_SETTINGS } from './core/generate.js';
export { seatMetrics, compareSeats, visibility, cValueMm, C_VALUE_REFERENCE_MM, clearance, CLEARANCE, eyeShiftForHeight } from './core/metrics.js';
export { toVenueJson, COORDINATE_NOTE } from './core/export.js';
export { validateConfig, ConfigError } from './core/validate.js';
export { PALETTE, colorFor } from './core/palette.js';
export { audienceBoxes } from './core/audience.js';
export { calibrationParams, applyCalibration, formatChanges, diffConfig } from './core/calibrate.js';
export { solvePose, solvePhotoCheck, compareWithModel, project, cameraBasis, aimAngles, hfovToF, fToHfov } from './core/solvePose.js';
