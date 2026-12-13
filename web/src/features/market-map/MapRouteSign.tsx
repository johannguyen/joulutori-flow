import { MAP_WIDTH, MAP_HEIGHT } from './mapCoordinates';
import { compactWalkingPath, mapRouteArrow } from './walkingPaths';

type WalkingPath = Parameters<typeof mapRouteArrow>[0];

export function MapRouteSign({ path }: { path: WalkingPath | null }) {
  if (!path) {
    return <span className="direction-signal" data-state="neutral" aria-hidden="true"><span className="signal-dot" /></span>;
  }
  const arrow = mapRouteArrow(compactWalkingPath(path), 6);
  return (
    <svg className="map-route-symbol" viewBox="0 0 40 40" width="1em" height="1em"
      aria-hidden="true" focusable="false" fill="none" stroke="currentColor"
      strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
      <polyline points={arrow.stem} />
      <polyline points={arrow.head} />
    </svg>
  );
}

export function MapRouteTrace({ path }: { path: WalkingPath }) {
  const arrow = mapRouteArrow(path, 8);
  return (
    <svg className="map-walking-trace" viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
      aria-hidden="true" focusable="false" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <g stroke="#f8ffe9" strokeWidth="7">
        <polyline points={arrow.stem} /><polyline points={arrow.head} />
      </g>
      <g stroke="#195335" strokeWidth="3.5">
        <polyline points={arrow.stem} /><polyline points={arrow.head} />
      </g>
    </svg>
  );
}
