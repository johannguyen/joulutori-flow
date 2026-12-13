import type { Camera } from '../../live-map/protocol';

export type AreaCounts = ReadonlyArray<number | null>;
const MAX_DOTS_PER_AREA = 51;

export function cameraTotal(camera: Camera, counts: AreaCounts | null) {
  if (!counts || !camera.areas.every(area => counts[area] != null)) return null;
  return camera.areas.reduce((sum, area) => sum + (counts[area] ?? 0), 0);
}

export function cameraLabel(camera: Camera, index: number, total: number | null) {
  const name = `Camera ${index + 1}, ${camera.name}, ${camera.areas.length} areas`;
  return total === null ? name : `${name}, ${total} people`;
}

export function peoplePerMapDot(counts: AreaCounts | null) {
  const peak = Math.max(0, ...(counts ?? []).map(count => count ?? 0));
  return Math.max(5, Math.ceil(peak / MAX_DOTS_PER_AREA));
}
