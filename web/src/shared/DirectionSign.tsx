import type { Direction } from '../live-map/protocol';
import { roadArrow } from './roadArrows';

export const directionHeadings: Record<Direction, string> = {
  '←': 'left', '→': 'right', '↑': 'straight ahead', '↓': 'back',
  '↖': 'ahead left', '↗': 'ahead right', '↙': 'sharp left', '↘': 'sharp right',
};

interface Props {
  className: string;
  junctionId: string;
  branches: readonly Direction[];
  labels: readonly (string | null)[];
  direction: Direction | null;
  name?: string;
}

export function DirectionSign({ className, junctionId, branches, labels, direction, name }: Props) {
  const listLayout = branches.length > 2 || new Set(branches).size !== branches.length;
  const choices = branches.map((branch, index) => labels[index]
    ? `${labels[index]}: ${directionHeadings[branch]}` : directionHeadings[branch]).join('; ');
  const suggestion = direction
    ? `Quieter aisle: ${labels[branches.indexOf(direction)] ?? directionHeadings[direction]}`
    : 'No quieter aisle indicated';
  const label = branches.length ? `Available directions ${choices}. ${suggestion}` : 'Waiting for directions';
  const accessibleName = name ? `${name}, ${label}` : label;

  return (
    <span
      className={className}
      role="img"
      aria-label={accessibleName}
      title={name ? accessibleName : undefined}
      data-junction={junctionId}
      data-layout={listLayout ? 'list' : undefined}
      data-directed={direction !== null}
      data-recommended-direction={direction ?? undefined}
    >
      {branches.length === 0 ? '–' : branches.map((branch, index) => {
        const destination = labels[index] ?? null;
        const arrow = roadArrow(junctionId, branch, destination);
        return (
          <span key={`${branch}-${index}`} className="plate-arrow" data-direction={branch} data-recommended={branch === direction} aria-hidden="true">
            <span className="plate-glyph">
              {arrow ? (
                <svg className="road-arrow" viewBox="0 0 48 32" width="1em" height=".8em"
                  aria-hidden="true" focusable="false" fill="none" stroke="currentColor"
                  strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points={arrow.stem} />
                  <polyline points={arrow.head} />
                </svg>
              ) : branch}
            </span>
            {destination && <span className="plate-label">{destination}</span>}
          </span>
        );
      })}
    </span>
  );
}
