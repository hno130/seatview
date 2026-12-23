// 설정 파일 검사. 틀린 곳을 경로와 함께 한국어로 알려준다.

export const VENUE_TYPES = ['theater', 'cinema', 'baseball', 'football', 'arena'];
export const FOCUS_TYPES = ['proscenium', 'screen', 'diamond', 'pitch', 'court'];
export const EVIDENCE_GRADES = ['A', 'B', 'C'];

export class ConfigError extends Error {
  constructor(problems) {
    super('설정 파일에 문제가 있어요:\n- ' + problems.join('\n- '));
    this.name = 'ConfigError';
    this.problems = problems;
  }
}

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isXZ = (v) => Array.isArray(v) && v.length === 2 && v.every(isNum);
const isXYZ = (v) => Array.isArray(v) && v.length === 3 && v.every(isNum);

function checkBlock(b, path, problems) {
  if (!b || typeof b !== 'object') {
    problems.push(`${path}: 블록은 객체여야 해요.`);
    return;
  }
  if (b.kind !== undefined && !['normal', 'wheelchair'].includes(b.kind)) {
    problems.push(`${path}.kind: 'normal' 또는 'wheelchair'여야 해요.`);
  }
  for (const key of ['id', 'floor', 'section', 'name']) {
    if (typeof b[key] !== 'string' || !b[key]) problems.push(`${path}.${key}: 문자열이 필요해요.`);
  }
  if (typeof b.floor === 'string' && b.floor.includes('-')) {
    problems.push(`${path}.floor: 좌석 코드 구분자 '-'는 쓸 수 없어요.`);
  }
  if (typeof b.section === 'string' && b.section.includes('-')) {
    problems.push(`${path}.section: 좌석 코드 구분자 '-'는 쓸 수 없어요.`);
  }

  const bl = b.baseline;
  if (!bl) problems.push(`${path}.baseline: 첫 열 기준선이 필요해요.`);
  else if (bl.type === 'line') {
    if (!isXZ(bl.from) || !isXZ(bl.to)) problems.push(`${path}.baseline: line은 from, to에 [x, z]가 필요해요.`);
    else if (bl.from[0] === bl.to[0] && bl.from[1] === bl.to[1]) problems.push(`${path}.baseline: from과 to가 같은 점이에요.`);
  } else if (bl.type === 'arc') {
    if (!isXZ(bl.center)) problems.push(`${path}.baseline.center: [x, z]가 필요해요.`);
    if (!isNum(bl.radius) || bl.radius <= 0) problems.push(`${path}.baseline.radius: 0보다 큰 숫자가 필요해요.`);
    if (!isNum(bl.startDeg) || !isNum(bl.endDeg) || bl.startDeg === bl.endDeg) {
      problems.push(`${path}.baseline: startDeg와 endDeg는 서로 다른 숫자여야 해요.`);
    }
  } else problems.push(`${path}.baseline.type: 'line' 또는 'arc'만 쓸 수 있어요.`);

  const r = b.rows;
  if (!r) problems.push(`${path}.rows: 열 정보가 필요해요.`);
  else {
    if (!Number.isInteger(r.count) || r.count < 1) problems.push(`${path}.rows.count: 1 이상의 정수가 필요해요.`);
    if (r.depth !== undefined && (!isNum(r.depth) || r.depth <= 0)) problems.push(`${path}.rows.depth: 0보다 큰 숫자가 필요해요.`);
    const riseKinds = ['rise', 'rakeDeg', 'rises'].filter((k) => r[k] !== undefined);
    if (riseKinds.length > 1) problems.push(`${path}.rows: rise, rakeDeg, rises 중 하나만 쓰세요.`);
    if (r.rakeDeg !== undefined && (!isNum(r.rakeDeg) || r.rakeDeg < 0 || r.rakeDeg >= 60)) {
      problems.push(`${path}.rows.rakeDeg: 0 이상 60 미만의 각도가 필요해요.`);
    }
    if (r.rises !== undefined && (!Array.isArray(r.rises) || r.rises.length !== Math.max(0, (r.count || 1) - 1) || !r.rises.every(isNum))) {
      problems.push(`${path}.rows.rises: 열 수보다 1 적은 길이의 숫자 배열이 필요해요(열 사이 단 높이).`);
    }
    if (Array.isArray(r.labels) && r.labels.length < r.count) problems.push(`${path}.rows.labels: 열 수만큼 이름이 필요해요.`);
    if (r.offsets !== undefined && (!Array.isArray(r.offsets) || r.offsets.length !== r.count || !r.offsets.every(isNum) || r.offsets.some((v, i) => i > 0 && v <= r.offsets[i - 1]))) {
      problems.push(`${path}.rows.offsets: 열 수만큼, 앞에서 뒤로 커지는 숫자 배열이 필요해요(기준선에서 각 열 앞 가장자리까지 거리).`);
    }
  }

  const s = b.seats;
  if (!s) problems.push(`${path}.seats: 좌석 정보가 필요해요.`);
  else {
    const p = s.perRow;
    const okPerRow =
      p === 'fill' ||
      (Number.isInteger(p) && p > 0) ||
      (Array.isArray(p) && r && p.length === r.count && p.every((n) => Number.isInteger(n) && n >= 0) && p.some((n) => n > 0)) ||
      (p && typeof p === 'object' && !Array.isArray(p) && Number.isInteger(p.start) && isNum(p.delta ?? 0));
    if (!okPerRow) problems.push(`${path}.seats.perRow: 정수, 열 수만큼의 배열, 'fill', 또는 { start, delta }가 필요해요.`);
    if (s.numbering && !['left-to-right', 'right-to-left'].includes(s.numbering)) {
      problems.push(`${path}.seats.numbering: 'left-to-right' 또는 'right-to-left'만 쓸 수 있어요.`);
    }
    if (s.align && !['center', 'start', 'end'].includes(s.align)) problems.push(`${path}.seats.align: center, start, end 중 하나예요.`);
    if (s.rowArcs !== undefined && (!Array.isArray(s.rowArcs) || (r && s.rowArcs.length !== r.count) || !s.rowArcs.every((x) => x === null || (Array.isArray(x) && x.length === 2 && x.every(isNum))))) {
      problems.push(`${path}.seats.rowArcs: 열 수만큼의 [시작 각도, 끝 각도] 또는 null 배열이 필요해요.`);
    }
  }
  if (b.baseHeight !== undefined && !isNum(b.baseHeight)) problems.push(`${path}.baseHeight: 숫자가 필요해요.`);
}

export function validateConfig(cfg) {
  const problems = [];
  if (!cfg || typeof cfg !== 'object') throw new ConfigError(['설정이 객체가 아니에요.']);
  if (typeof cfg.id !== 'string' || !/^[a-z0-9-]+$/.test(cfg.id)) problems.push('id: 소문자·숫자·하이픈으로 된 문자열이 필요해요.');
  if (typeof cfg.name !== 'string' || !cfg.name) problems.push('name: 장소 이름이 필요해요.');
  if (!VENUE_TYPES.includes(cfg.type)) problems.push(`type: ${VENUE_TYPES.join(', ')} 중 하나예요.`);
  if (!cfg.focus || !FOCUS_TYPES.includes(cfg.focus.type)) problems.push(`focus.type: ${FOCUS_TYPES.join(', ')} 중 하나예요.`);
  if (cfg.evidence && cfg.evidence.grade && !EVIDENCE_GRADES.includes(cfg.evidence.grade)) {
    problems.push('evidence.grade: A, B, C 중 하나예요.');
  }
  if (!Array.isArray(cfg.blocks) || cfg.blocks.length === 0) problems.push('blocks: 좌석 블록이 한 개 이상 필요해요.');
  else {
    const ids = new Set();
    cfg.blocks.forEach((b, i) => {
      checkBlock(b, `blocks[${i}]`, problems);
      if (b && ids.has(b.id)) problems.push(`blocks[${i}].id: '${b.id}'가 중복이에요.`);
      if (b) ids.add(b.id);
    });
  }
  (cfg.extraOccluders || []).forEach((o, i) => {
    if (!isXYZ(o.center) || !isXYZ(o.size)) problems.push(`extraOccluders[${i}]: center와 size에 [x, y, z]가 필요해요.`);
  });
  if (problems.length) throw new ConfigError(problems);
  return cfg;
}
