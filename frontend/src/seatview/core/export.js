// 장소 데이터를 JSON으로 내보낸다. B(예매)와 공유하는 약속 파일이 이것이다.
// seatCode가 두 사람 코드를 잇는 열쇠다: 위치는 이 파일, 판매 상태는 회차별 DB.

import { seatMetrics } from './metrics.js';
import { round } from './math.js';

const r3 = (p) => ({ x: round(p.x), y: round(p.y), z: round(p.z) });

export const COORDINATE_NOTE =
  '단위 미터, Y축이 위. 공연장·영화관은 무대 앞 가장자리(스크린 면)가 z=0이고 객석은 +z 쪽. ' +
  '축구장·체육관은 경기면 중심, 야구장은 홈플레이트가 원점이고 중견수 방향이 -z. ' +
  'map.x, map.y는 위에서 내려다본 배치도 좌표(0~1).';

export function toVenueJson(venue, { metrics = false, onProgress } = {}) {
  const total = venue.seats.length;
  const seats = venue.seats.map((s, i) => {
    const out = {
      seatCode: s.seatCode,
      label: s.label,
      floor: s.floor,
      section: s.section,
      row: s.row,
      number: s.number,
      map: { x: round(s.map.x, 4), y: round(s.map.y, 4) },
      eye: r3(s.eye),
    };
    if (metrics) {
      const m = seatMetrics(venue, s);
      out.metrics = {
        distance: m.distance,
        headTurnDeg: m.headTurnDeg,
        pitchDeg: m.pitchDeg,
        refAngularDeg: m.refAngularDeg,
        coverageDeg: m.coverageDeg,
        visibility: { overall: m.visibility.overall, left: m.visibility.left, center: m.visibility.center, right: m.visibility.right },
        cValueMm: m.cValueMm,
        clearanceCm: m.clearanceCm,
      };
      if (onProgress && i % 500 === 0) onProgress(i, total);
    }
    return out;
  });
  return {
    schemaVersion: 1,
    venueId: venue.id,
    name: venue.name,
    type: venue.type,
    layout: venue.layout?.name ?? null,
    evidence: venue.evidence,
    dimensionsVerified: venue.dimensionsVerified,
    coordinateSystem: COORDINATE_NOTE,
    camera: { fovDeg: venue.settings.fov, eyeHeight: venue.settings.eyeHeight, lookAt: r3(venue.focus.target), lookLabel: venue.focus.lookLabel },
    reference: venue.focus.reference.label,
    featuredSeats: venue.featuredSeats,
    seatCount: total,
    seats,
  };
}
