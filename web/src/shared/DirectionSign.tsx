import type { Direction } from '../live-map/protocol';

const headings: Record<Direction, string> = {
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
  const choices = branches.map((branch, index) => labels[index] ?? headings[branch]).join(' and ');
  const suggestion = direction
    ? `Quieter aisle: ${labels[branches.indexOf(direction)] ?? headings[direction]}`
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
      data-directed={direction !== null}
      data-recommended-direction={direction ?? undefined}
    >
      {branches.length === 0 ? '–' : branches.map((branch, index) => (
        <span key={branch} className="plate-arrow" data-direction={branch} data-recommended={branch === direction} aria-hidden="true">
          <span className="plate-glyph">{branch}</span>
          {labels[index] && <span className="plate-label">{labels[index]}</span>}
        </span>
      ))}
    </span>
  );
}
