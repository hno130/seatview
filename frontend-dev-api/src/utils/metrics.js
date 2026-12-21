// 비교 API의 지표를 화면 글자로 바꾼다. 숫자는 서버 값을 그대로 쓴다.
import { BASE_HEIGHT_CM, formatClearance, formatDistance, formatHeadTurn, formatPitch, formatVisibility } from './format';

export const CLEARANCE_LABEL = `앞사람 머리 위 여유 (키 ${BASE_HEIGHT_CM}cm 기준)`;

/** 지표 5종: [{ key, label, value }] */
export function metricItems(m) {
  return [
    { key: 'distance', label: '무대 중심까지', value: formatDistance(m?.distanceM) },
    { key: 'turn', label: '고개 돌림', value: formatHeadTurn(m?.headTurnDeg) },
    { key: 'pitch', label: '시선', value: formatPitch(m?.pitchDeg) },
    { key: 'visibility', label: '가림 없이 보이는 비율', value: formatVisibility(m?.visibility) },
    { key: 'clearance', label: CLEARANCE_LABEL, value: m ? formatClearance(m.clearanceCm) : '-' },
  ];
}

const hasFinalConsonant = (word) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0;
};
const topic = (word) => `${word}${hasFinalConsonant(word) ? '은' : '는'}`;

/** 거리 비: 가까울수록 배우가 크게 보인다. b가 a의 몇 배 크기인지 */
export function sizeRatio(a, b) {
  if (!a?.distanceM || !b?.distanceM) return null;
  return Number(a.distanceM) / Number(b.distanceM);
}

export function sizeRatioText(a, b, nameA) {
  const ratio = sizeRatio(a, b);
  if (ratio == null) return '-';
  if (Math.abs(ratio - 1) < 0.05) return '같음';
  return `${nameA}의 약 ${ratio.toFixed(1)}배`;
}

/** "한눈에 보면" 문장들 */
export function compareSummary(a, b, nameA, nameB) {
  if (!a || !b) return [];
  const lines = [];
  const ratio = sizeRatio(a, b);
  if (ratio != null) {
    if (Math.abs(ratio - 1) < 0.05) lines.push(`두 자리 모두 무대 중심까지 ${formatDistance(a.distanceM)}로 거의 같아요.`);
    else if (ratio > 1) lines.push(`${nameB}에서 배우는 ${nameA}의 약 ${ratio.toFixed(1)}배 크기로 보여요.`);
    else lines.push(`${nameA}에서 배우는 ${nameB}의 약 ${(1 / ratio).toFixed(1)}배 크기로 보여요.`);
  }

  const turnA = Number(a.headTurnDeg ?? 0);
  const turnB = Number(b.headTurnDeg ?? 0);
  const [wideName, wideTurn] = Math.abs(turnB) >= Math.abs(turnA) ? [nameB, turnB] : [nameA, turnA];
  if (Math.abs(wideTurn) >= 10) {
    lines.push(`${topic(wideName)} 고개를 ${wideTurn > 0 ? '오른쪽' : '왼쪽'}으로 약 ${Math.round(Math.abs(wideTurn))}° 돌려야 해요.`);
  } else {
    lines.push(`고개 돌림 차이는 약 ${Math.round(Math.abs(turnA - turnB))}°라 방향은 거의 같아요.`);
  }

  const visA = Number(a.visibility ?? 1);
  const visB = Number(b.visibility ?? 1);
  if (visA >= 0.995 && visB >= 0.995) lines.push('두 자리 모두 가림 없이 보여요.');
  else {
    const [lowName, low] = visB <= visA ? [nameB, visB] : [nameA, visA];
    lines.push(`${topic(lowName)} 무대의 약 ${Math.round((1 - low) * 100)}%가 가려져요.`);
  }

  for (const [name, m] of [[nameA, a], [nameB, b]]) {
    if (m.clearanceCm != null && Number(m.clearanceCm) < 0) {
      lines.push(`${topic(name)} 앞사람 머리에 가릴 여지가 있어요 (키 ${BASE_HEIGHT_CM}cm 기준).`);
    }
  }
  return lines;
}
