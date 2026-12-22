// 공연 배치(체육관 한쪽 끝에 무대를 세운 배치)에서 무대 뒤가 되는 자리를 가려낸다.
// 무대 뒷벽보다 뒤에 있는 자리는 벽 뒷면만 보여서 실제 공연에서도 팔지 않는다. 배치도에서 빼고 고를 수 없게 한다.
// 좌석 생성기는 블록 단위로만 뺄 수 있어서(removeBlocks), 블록 일부만 무대 뒤인 곳은 여기서 좌석 단위로 가른다.

// 뒷벽 바로 옆(벽에서 무대 쪽으로 3m 안)도 벽 옆면만 보여서 같이 뺀다
const SIDE_MARGIN_M = 3;

/** 무대와 뒷벽. 무대를 한쪽에 세운 체육관 배치가 아니면 null */
function stageWall(generated) {
  if (generated.focus?.type !== 'court') return null;
  const boxes = (generated.focus.primitives ?? []).filter((p) => p.kind === 'box');
  const stage = boxes.find((p) => p.material === 'stage');
  const wall = boxes.find((p) => p.material === 'screen');
  if (!stage || !wall) return null;
  const dx = stage.center.x - wall.center.x;
  const dz = stage.center.z - wall.center.z;
  const len = Math.hypot(dx, dz) || 1;
  return { wall, forward: { x: dx / len, z: dz / len } };
}

/**
 * 무대 뒤라서 팔지 않는 좌석 코드.
 * @param {object} generated 생성기의 generateVenue 결과
 * @returns {Set<string>}
 */
export function seatsBehindStage(generated) {
  const found = stageWall(generated);
  const hidden = new Set();
  if (!found) return hidden;
  const { wall, forward } = found;
  for (const seat of generated.seats) {
    // 뒷벽이 놓인 면에서 무대 쪽으로 얼마나 나와 있는지. 음수면 벽 뒤다.
    const ahead = (seat.position.x - wall.center.x) * forward.x + (seat.position.z - wall.center.z) * forward.z;
    if (ahead < SIDE_MARGIN_M) hidden.add(seat.seatCode);
  }
  return hidden;
}
