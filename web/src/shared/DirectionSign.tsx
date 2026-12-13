import type { Direction, JunctionSign } from '../live-map/protocol';
import { roadArrow } from './roadArrows';

export const directionHeadings: Record<Direction, string> = {
  '←': 'left', '→': 'right', '↑': 'straight ahead', '↓': 'back',
  '↖': 'ahead left', '↗': 'ahead right', '↙': 'sharp left', '↘': 'sharp right',
};

interface Props {
  sign?: JunctionSign;
  direction: Direction | null;
  mapRotation?: number;
}

export function DirectionSign({ sign, direction, mapRotation }: Props) {
  const first = direction && sign ? sign.branches.indexOf(direction) : -1;
  const unique = direction && sign && first >= 0 && sign.branches.lastIndexOf(direction) === first;
  // A specific route index selects its road-style glyph. A shared heading
  // intentionally has no destination, even when two routes use the same arrow.
  const selected = direction && sign ? sign.recommended_branch ?? (unique ? first : -1) : -1;
  const destination = sign?.branch_labels[selected] ?? null;
  const arrow = sign && direction ? roadArrow(sign.id, direction, destination) : null;
  const description = direction
    ? `Recommended: ${directionHeadings[direction]}${destination ? ` toward ${destination}` : ''}`
    : 'Neutral: no recommended direction';

  return (
    <span className="direction-signal" role="img" aria-label={description}
      data-state={direction ? 'arrow' : 'neutral'} data-direction={direction ?? undefined}
      style={direction && mapRotation !== undefined ? { transform: `rotate(${mapRotation}rad)` } : undefined}>
      {direction === null ? (
        <span className="signal-dot" aria-hidden="true" />
      ) : arrow ? (
        <svg className="road-arrow" viewBox="0 0 48 32" width="1em" height=".8em"
          aria-hidden="true" focusable="false" fill="none" stroke="currentColor"
          strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
          <polyline points={arrow.stem} />
          <polyline points={arrow.head} />
        </svg>
      ) : (
        <span aria-hidden="true">{direction}</span>
      )}
    </span>
  );
}
