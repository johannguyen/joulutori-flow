import type { Direction } from '../live-map/protocol.ts';

type Point = readonly [x: number, y: number];
type Path = readonly [Point, Point, ...Point[]];
type RouteDrawing = { first: Direction; path: Path; passJunctionAt?: Point };

// Visitor-relative sketches of the next turns, not scale drawings. These are
// presentation only: the backend heading remains the first move on each route.
const westAisleTurn: RouteDrawing = { first: '↖', path: [[23, 26], [10, 9], [38, 9]] };

const drawings: Readonly<Record<string, Readonly<Record<string, RouteDrawing>>>> = {
  'fountain-stall-15': {
    'Turn at stall 14': { first: '→', path: [[5, 6], [36, 6], [36, 26]] },
    'Turn at stall 34': { first: '→', path: [[5, 5], [19, 5], [19, 15], [36, 15], [36, 26]] },
  },
  kauppakatu: {
    'Stall 14': { first: '↑', path: [[12, 27], [12, 8], [39, 8]] },
    'Stall 34': { first: '↑', path: [[12, 27], [12, 8], [39, 8]], passJunctionAt: [12, 19] },
  },
  central: {
    'Stall 4': { first: '←', path: [[42, 25], [13, 25], [13, 6]] },
  },
  'stall-47-fork': {
    'Stall 14': westAisleTurn,
    'Stall 9': westAisleTurn,
    'Stall 4': westAisleTurn,
  },
  'donut-east-via-2': {
    'Right aisle': { first: '↑', path: [[12, 27], [12, 8], [39, 8]] },
    'Far left: stall 9': { first: '←', path: [[42, 25], [9, 25], [9, 6]] },
  },
};

function svgPoints(points: readonly Point[]) {
  return points.map(([x, y]) => `${x},${y}`).join(' ');
}

export function roadArrow(junctionId: string, branch: Direction, label: string | null) {
  const sign = Object.hasOwn(drawings, junctionId) ? drawings[junctionId] : undefined;
  const drawing = label && sign && Object.hasOwn(sign, label) ? sign[label] : undefined;
  if (!drawing || drawing.first !== branch) return null;

  const path = drawing.path;
  const [x, y] = path[path.length - 1];
  const [previousX, previousY] = path[path.length - 2];
  const dx = x - previousX;
  const dy = y - previousY;
  const length = Math.hypot(dx, dy);
  const u = dx / length;
  const v = dy / length;
  const backX = x - 6 * u;
  const backY = y - 6 * v;
  const crossing = drawing.passJunctionAt;
  return {
    crossing: crossing && svgPoints([[crossing[0] - 6, crossing[1]], [crossing[0] + 6, crossing[1]]]),
    stem: svgPoints(path),
    head: svgPoints([[backX - 6 * v, backY + 6 * u], [x, y], [backX + 6 * v, backY - 6 * u]]),
  };
}
