// 예매 시작 전 미리 보기에서 고른 자리를 이 브라우저에 기억해 둔다.
// 예매가 열린 뒤 좌석 화면에 처음 들어오면 그 자리를 다시 골라 준다.
import { local } from './storage';

const KEY = 'vvs.previewPicks';

function readAll() {
  try {
    return JSON.parse(local.get(KEY)) ?? {};
  } catch {
    return {};
  }
}

/** @returns {{ party: number, codes: string[] } | null} */
export function readPreviewPicks(scheduleId) {
  return readAll()[scheduleId] ?? null;
}

export function savePreviewPicks(scheduleId, party, codes) {
  const all = readAll();
  if (codes.length) all[scheduleId] = { party, codes };
  else delete all[scheduleId];
  local.set(KEY, JSON.stringify(all));
}

export function clearPreviewPicks(scheduleId) {
  savePreviewPicks(scheduleId, 1, []);
}
