// 고정 응답용 장소 10곳. 우리금융아트홀은 예전부터 쓰던 고정 좌석(venue.js)을 그대로 쓰고,
// 나머지는 public/venues/<장소>.json을 좌석 생성기(src/seatview)로 펼쳐 좌석 목록을 만든다.
// 실제 서비스에서는 이 목록이 DB의 venue·seat 표(docs/seed/*.sql)에서 온다.
import { MOCK_SEATS, MOCK_SEAT_BY_CODE, MOCK_SEAT_BY_ID } from './venue';
import { seatsBehindStage } from '@/venue/stageRules';

const generatorModules = import.meta.glob('../../seatview/index.js');
const loadGenerator = generatorModules['../../seatview/index.js'] ?? null;

// seatCount는 목록 화면에서 좌석을 펼치지 않고 남은 좌석 수를 어림할 때만 쓴다
export const MOCK_VENUES = [
  { venueId: 1, key: 'woori-art-hall', name: '우리금융아트홀', grade: 'A', seatCount: 1184 },
  { venueId: 2, key: 'arko-main-hall', name: '아르코예술극장 대극장', grade: 'B', seatCount: 600 },
  { venueId: 3, key: 'seoul-film-center-1', name: '서울영화센터 1관', grade: 'C', seatCount: 166 },
  { venueId: 4, key: 'cgv-yongsan-imax', name: 'CGV 용산아이파크몰 IMAX관', grade: 'C', seatCount: 624 },
  { venueId: 5, key: 'live-arena', name: '티켓링크 라이브 아레나', grade: 'A', seatCount: 2821 },
  { venueId: 6, key: 'kspo-dome', name: 'KSPO DOME', grade: 'A', seatCount: 10576 },
  { venueId: 7, key: 'nc-park', name: '창원NC파크', grade: 'B', seatCount: 9042 },
  { venueId: 8, key: 'gocheok-skydome', name: '고척스카이돔', grade: 'B', seatCount: 17263 },
  { venueId: 9, key: 'daegu-im-bank-park', name: '대구iM뱅크파크', grade: 'B', seatCount: 12456 },
  { venueId: 10, key: 'daejeon-wc', name: '대전월드컵경기장', grade: 'B', seatCount: 25010 },
].map((v) => ({ ...v, modelUrl: `/venues/${v.key}.json` }));

export const venueByKey = (key) => MOCK_VENUES.find((v) => v.key === key);

const round1 = (n) => Math.round(n * 10) / 10;
const fixedMetrics = ({ distanceM, headTurnDeg, pitchDeg, visibility, clearanceCm }) => ({ distanceM, headTurnDeg, pitchDeg, visibility, clearanceCm });
const FIXED = { seats: MOCK_SEATS, byCode: MOCK_SEAT_BY_CODE, byId: MOCK_SEAT_BY_ID, metricsOf: fixedMetrics };

const stores = new Map();
/** 이미 펼쳐 둔 장소면 그 좌석 목록, 아니면 null (기다리지 않는다) */
export const loadedStore = (venue) => (venue.key === 'woori-art-hall' || !loadGenerator ? FIXED : stores.get(venue.key)?.value ?? null);

/**
 * 장소의 좌석 목록.
 * @returns {Promise<{ seats, byCode: Map, byId: Map, metricsOf(seat): object }>}
 *   seats의 항목: { seatId, seatCode, floor, section, rowLabel, seatNumber, kind, gradeName, distanceM, headTurnDeg }
 */
export function venueStore(venue) {
  if (venue.key === 'woori-art-hall' || !loadGenerator) return Promise.resolve(FIXED);
  if (!stores.has(venue.key)) {
    const entry = { value: null };
    entry.promise = build(venue).then((store) => { entry.value = store; return store; });
    stores.set(venue.key, entry);
  }
  return stores.get(venue.key).promise;
}

async function build(venue) {
  const [{ generateVenue, seatMetrics }, config] = await Promise.all([
    loadGenerator(),
    fetch(venue.modelUrl).then((r) => r.json()),
  ]);
  const generated = generateVenue(config);
  // 바라보는 곳: 무대가 있으면 무대 가운데, 없으면 경기장 가운데
  const stage = (generated.focus?.primitives ?? []).find((p) => p.material === 'stage' || p.material === 'screen');
  const fx = stage?.center.x ?? 0;
  const fz = stage?.center.z ?? (['proscenium', 'screen'].includes(generated.focus?.type) ? -2 : 0);
  // 무대 뒤라서 팔지 않는 자리는 뺀다(배치도와 같은 규칙)
  const behindStage = seatsBehindStage(generated);
  const seats = generated.seats.map((s, index) => {
    const dx = fx - s.position.x, dz = fz - s.position.z;
    // 고개 돌림: 앉은 방향과 무대 방향 사이 각도(+가 오른쪽)
    const turn = (Math.atan2(s.facing.x * dz - s.facing.z * dx, s.facing.x * dx + s.facing.z * dz) * 180) / Math.PI;
    return {
      seatId: venue.venueId * 100000 + index + 1,
      seatCode: s.seatCode,
      floor: s.floor,
      section: s.section,
      rowLabel: String(s.row),
      seatNumber: s.number,
      kind: s.kind === 'wheelchair' ? 'WHEELCHAIR' : 'NORMAL',
      distanceM: round1(Math.hypot(dx, dz, s.position.y)),
      headTurnDeg: round1(turn),
      source: s,
    };
  }).filter((seat) => !behindStage.has(seat.seatCode));
  // 가격 등급: 가까운 30%는 VIP, 다음 40%는 R, 나머지는 S
  const order = [...seats].sort((a, b) => a.distanceM - b.distanceM);
  order.forEach((seat, i) => { seat.gradeName = i < order.length * 0.3 ? 'VIP' : i < order.length * 0.7 ? 'R' : 'S'; });
  const cache = new Map();
  /** 지표 5개는 좌석을 비교할 때만 생성기로 제대로 계산한다(좌석이 많아 미리 다 하지 않는다) */
  const metricsOf = (seat) => {
    if (!cache.has(seat.seatId)) {
      const m = seatMetrics(generated, seat.source);
      cache.set(seat.seatId, {
        distanceM: round1(m.distance),
        headTurnDeg: round1(m.headTurnDeg),
        pitchDeg: round1(m.pitchDeg),
        visibility: Math.round(m.visibility.overall * 100) / 100,
        clearanceCm: m.clearanceCm ?? null,
      });
    }
    return cache.get(seat.seatId);
  };
  return { seats, byCode: new Map(seats.map((s) => [s.seatCode, s])), byId: new Map(seats.map((s) => [s.seatId, s])), metricsOf };
}
