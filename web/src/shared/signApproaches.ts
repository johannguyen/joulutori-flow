import type { JunctionSign } from '../live-map/protocol.ts';

const bearings = ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'];

export function arrivalSide({ arrival_point, decision_point }: JunctionSign) {
  const x = arrival_point[0] - decision_point[0];
  const y = arrival_point[1] - decision_point[1];
  const sector = Math.round(Math.atan2(y, x) / (Math.PI / 4));
  return bearings[(sector + 8) % 8];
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
