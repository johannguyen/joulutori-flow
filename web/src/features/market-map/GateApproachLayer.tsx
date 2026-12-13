import gateApproaches from '../../../assets/gate-approaches.json';
import { MAP_HEIGHT, MAP_WIDTH } from './mapCoordinates';

export type GateApproach = (typeof gateApproaches)[number];
export { gateApproaches };

export function GateApproachLayer({ approach }: { approach: GateApproach }) {
  const coordinates = approach.points.map(([x, y]) => `${x},${y}`).join(' ');
  return (
    <svg className="gate-approach-layer" viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
      role="img" aria-label={`Proposed inward walking route from ${approach.name}`}>
      <defs>
        <marker id="gate-route-arrow" viewBox="0 0 10 10" refX="8" refY="5"
          markerWidth="2.8" markerHeight="2.8" orient="auto">
          <path d="M 0 0 L 10 5 L 0 10 Z" fill="#00785a" />
        </marker>
      </defs>
      <polyline className="gate-approach-halo" points={coordinates} />
      <polyline className="gate-approach-path" points={coordinates} markerEnd="url(#gate-route-arrow)" />
    </svg>
  );
}
