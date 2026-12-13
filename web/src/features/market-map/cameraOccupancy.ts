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

export const crowdShareLegend = [
  { band: 'lower', label: 'Lower' },
  { band: 'moderate', label: 'Moderate' },
  { band: 'higher', label: 'Higher' },
  { band: 'unknown', label: 'No reading' },
] as const;

export type CrowdShareBand = (typeof crowdShareLegend)[number]['band'];

// Use the entire market total, not a camera subtotal or just the visible areas.
// The band encodes a share of visitors, not people per square metre.
export function crowdShareBand(count: number | null | undefined, total: number | null): CrowdShareBand {
  if (count == null || total == null || count < 0 || count > total) return 'unknown';
  if (count === 0 || count * 10 < total) return 'lower';
  if (count * 4 < total) return 'moderate';
  return 'higher';
}
