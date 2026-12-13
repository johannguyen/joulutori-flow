import type { JunctionSign } from '../live-map/protocol.ts';

const bearings = ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'];

export function arrivalSide({ arrival_point, decision_point }: JunctionSign) {
  const x = arrival_point[0] - decision_point[0];
  const y = arrival_point[1] - decision_point[1];
  const sector = Math.round(Math.atan2(y, x) / (Math.PI / 4));
  return bearings[(sector + 8) % 8];
}

// Monitor arrows use up as forward. Rotate that local coordinate frame so
// forward points from the arrival marker toward the junction on the map.
export function mapArrowRotation({ arrival_point, decision_point }: Pick<JunctionSign, 'arrival_point' | 'decision_point'>) {
  const dx = decision_point[0] - arrival_point[0];
  const dy = decision_point[1] - arrival_point[1];
  return dx === 0 && dy === 0 ? 0 : Math.atan2(dx, -dy);
}

export function groupSigns(signs: readonly JunctionSign[]) {
  const groups = new Map<number, JunctionSign[]>();
  for (const sign of signs) {
    const group = groups.get(sign.display_id);
    if (group) group.push(sign);
    else groups.set(sign.display_id, [sign]);
  }
  return [...groups.values()];
}
