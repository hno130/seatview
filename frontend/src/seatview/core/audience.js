// 관객을 앉힌 모습. 빈 객석과 꽉 찬 객석은 보이는 것이 다르다(앞사람 머리와 어깨가 무대 아래쪽을 가린다).
// 숫자 지표(C값)는 metrics.js가 따로 계산하고, 여기서는 화면에 그릴 상자만 만든다.
//
// 사람 치수(가정): 눈은 바닥에서 settings.eyeHeight, 머리 꼭대기는 눈보다 0.12m 위(C값 계산과 같은 기준),
// 머리 너비 0.17m, 어깨 너비 0.44m, 어깨 높이는 눈보다 0.27m 아래.

import { v3, sub, scale, rightOf, rotYForAxis } from './math.js';

/**
 * @param venue    generateVenue() 결과
 * @param options  { exclude: 좌석 코드 배열(비워 둘 자리. 비교하는 두 자리를 넣는다), occupied: (seat) => boolean }
 * @returns { torsos: box[], heads: box[], seatCodes: string[] }  세 배열은 같은 순서
 */
export function audienceBoxes(venue, { exclude = [], occupied } = {}) {
  const skip = new Set(exclude);
  const torsos = [];
  const heads = [];
  const seatCodes = [];
  for (const s of venue.seats) {
    if (skip.has(s.seatCode) || s.kind === 'wheelchair') continue;
    if (occupied && !occupied(s)) continue;
    const rotY = rotYForAxis(rightOf(s.facing));
    const floorY = s.position.y;
    const shoulderY = s.eye.y - 0.27;
    const seatTop = floorY + 0.45;
    const tc = sub(s.position, scale(s.facing, 0.1)); // 몸통은 눈보다 조금 뒤
    torsos.push({ kind: 'box', center: v3(tc.x, (seatTop + shoulderY) / 2, tc.z), size: v3(0.44, Math.max(0.1, shoulderY - seatTop), 0.24), rotY, material: 'audience', layer: 10 });
    const hc = sub(s.position, scale(s.facing, 0.08));
    heads.push({ kind: 'box', center: v3(hc.x, s.eye.y - 0.01, hc.z), size: v3(0.17, 0.26, 0.2), rotY, material: 'audience', layer: 10 });
    seatCodes.push(s.seatCode);
  }
  return { torsos, heads, seatCodes };
}
