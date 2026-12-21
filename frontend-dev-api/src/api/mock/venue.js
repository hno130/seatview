// 고정 응답용 가짜 객석. 실제 좌석 위치와 지표는 좌석 생성기(src/seatview)와 DB에서 온다.
// 여기 값은 화면 흐름을 확인하기 위한 것일 뿐, 우리금융아트홀의 실제 배치가 아니다.

const pad2 = (n) => String(n).padStart(2, '0');
const round1 = (n) => Math.round(n * 10) / 10;

const BLOCKS = [
  { floor: '1F', section: 'A', first: 1, count: 12, x0: 0.05, x1: 0.27, rows: 22, grade: () => 'R' },
  { floor: '1F', section: 'B', first: 13, count: 20, x0: 0.31, x1: 0.69, rows: 22, grade: (r) => (r <= 14 ? 'VIP' : 'R') },
  { floor: '1F', section: 'C', first: 33, count: 12, x0: 0.73, x1: 0.95, rows: 22, grade: () => 'R' },
  { floor: '2F', section: 'D', first: 1, count: 12, x0: 0.05, x1: 0.27, rows: 6, grade: () => 'S' },
  { floor: '2F', section: 'E', first: 13, count: 20, x0: 0.31, x1: 0.69, rows: 6, grade: () => 'S' },
  { floor: '2F', section: 'F', first: 33, count: 12, x0: 0.73, x1: 0.95, rows: 6, grade: () => 'S' },
];

function rowY(floor, row) {
  if (floor === '2F') return 0.8 + (row - 1) * 0.03;
  return 0.05 + (row - 1) * 0.027 + (row > 14 ? 0.02 : 0);
}

function metrics(floor, row, x, y) {
  const dx = (x - 0.5) * 30;
  const dz = 6 + y * 34;
  const turn = (Math.atan2(-dx, dz) * 180) / Math.PI;
  return {
    distanceM: round1(Math.hypot(dx, dz)),
    headTurnDeg: round1(turn),
    pitchDeg: floor === '2F' ? round1(-12 - row) : round1(6 - row * 0.5),
    visibility: Math.round((1 - Math.min(0.12, Math.abs(turn) / 300)) * 100) / 100,
    clearanceCm: floor === '2F' ? 12.4 : row === 1 ? null : round1(-3.5 + row * 0.7),
  };
}

function build() {
  const seats = [];
  for (const b of BLOCKS) {
    for (let row = 1; row <= b.rows; row += 1) {
      for (let i = 0; i < b.count; i += 1) {
        const number = b.first + i;
        const x = b.x0 + ((b.x1 - b.x0) * i) / (b.count - 1);
        const y = rowY(b.floor, row);
        seats.push({
          seatCode: `${b.floor}-${b.section}-${pad2(row)}-${pad2(number)}`,
          floor: b.floor,
          section: b.section,
          rowLabel: String(row),
          seatNumber: number,
          kind: 'NORMAL',
          gradeName: b.grade(row),
          x,
          y,
          ...metrics(b.floor, row, x, y),
        });
      }
    }
  }
  // 휠체어석 12석: 1층 뒤쪽 양 끝
  for (const [section, x0] of [['A', 0.05], ['C', 0.85]]) {
    for (let n = 1; n <= 6; n += 1) {
      const x = x0 + (n - 1) * 0.02;
      const y = rowY('1F', 23) + 0.01;
      seats.push({
        seatCode: `1F-${section}-WH-${pad2(n)}`,
        floor: '1F',
        section,
        rowLabel: 'WH',
        seatNumber: n,
        kind: 'WHEELCHAIR',
        gradeName: 'R',
        x,
        y,
        ...metrics('1F', 23, x, y),
      });
    }
  }
  return seats.map((seat, index) => ({ ...seat, seatId: index + 1 }));
}

export const MOCK_SEATS = build();
export const MOCK_SEAT_BY_CODE = new Map(MOCK_SEATS.map((s) => [s.seatCode, s]));
export const MOCK_SEAT_BY_ID = new Map(MOCK_SEATS.map((s) => [s.seatId, s]));

/** 2D 배치도용 위치 (생성기의 seat.map과 같은 0~1 좌표) */
export const MOCK_LAYOUT = MOCK_SEATS.map(({ seatCode, x, y, kind }) => ({ seatCode, x, y, kind }));
