import type { Direction, JunctionSign } from '../../live-map/protocol.ts';

type Point = readonly [number, number];
type Path = readonly [Point, Point, ...Point[]];

// J08 approaches the open lane from the southwest. J14 faces traffic
// coming the other way and guides it west to the stall aisles.
const j08OpenNorthAisle: Path = [[533, 322], [555, 320], [577, 308], [613, 309]];
const j14WestboundExit: Path = [[533, 322], [526, 334], [520, 354]];

// The two westbound choices from J08 share the curved aisle immediately
// below the café. They split at the opening east of stall 14.
const j08CafeAisle: Path = [[516, 378], [495, 369], [473, 361], [448, 356], [419, 353]];

// Hand-traced aisle centerlines on the bundled 1050 × 668 site map, from
// each decision point to beyond the next turn. These are schematic demo
// paths, not a survey of installed stands or an emergency routing graph.
export const walkingPaths: Readonly<Record<string, Readonly<Record<string, Path>>>> = {
  kauppakatu: {
    'Stall 9': [[367, 289], [357, 291], [349, 297], [348, 309], [343, 326], [331, 344]],
    'Stall 14': [[367, 289], [375, 289], [375, 357], [375, 369]],
    'Stall 34': [[367, 289], [375, 289], [375, 357], [475, 362], [505, 367], [505, 399]],
  },
  'fountain-stall-15': {
    'Stall 4 road': [[316, 366], [345, 353], [362, 331], [362, 278]],
    'Turn at stall 14': [[316, 366], [405, 366], [405, 400]],
    'Turn at stall 34': [[316, 366], [405, 366], [405, 373], [505, 373], [505, 399]],
  },
  central: {
    'Stall 4': [[414, 355], [364, 355], [359, 333], [363, 277]],
    'Stall 9': [[414, 355], [364, 355], [334, 353], [327, 343]],
    'Stall 34': [[414, 355], [477, 358], [505, 365], [505, 395]],
  },
  'donut-east-via-2': {
    'Right aisle': [[516, 378], [520, 354], [526, 334], ...j08OpenNorthAisle],
    'Stall 14': [...j08CafeAisle, [410, 367], [407, 383], [407, 405]],
    'Far left: stall 9': [...j08CafeAisle, [377, 351], [353, 349], [339, 340], [343, 326]],
    'Stall 4': [[516, 378], [512, 362], [479, 357], [382, 341], [365, 316], [365, 275]],
  },
  'north-market': {
    'Right aisle': [[629, 303], [610, 299], [589, 299], [571, 309]],
    'Left aisle': [[629, 303], [648, 305], [657, 321], [667, 342], [673, 356]],
  },
  'sauna-via-2': {
    'Left aisle': [[681, 514], [681, 536]],
    'Right aisle': [[681, 514], [681, 484], [683, 440]],
  },
  'raatihuone-entry': {
    'Fountain side': [[191, 481], [176, 457], [169, 434], [170, 401]],
    'Stall 24 side': [[191, 481], [232, 485], [239, 505], [244, 526]],
  },
  'stall-47-fork': {
    'Stall 34': [...j14WestboundExit, [516, 378], [505, 390], [505, 399]],
    'Stall 14': [...j14WestboundExit, [483, 367], [413, 368], [405, 384], [405, 403]],
    'Stall 9': [...j14WestboundExit, [483, 367], [413, 368], [349, 365], [336, 351]],
    'Stall 4': [...j14WestboundExit, [479, 357], [382, 341], [365, 316], [365, 275]],
  },
};

type RouteSelection = Pick<JunctionSign, 'id' | 'branches' | 'branch_labels' | 'recommended_branch'>;

export function recommendedWalkingPath(
  sign: RouteSelection,
  direction: Direction | null,
  view: 'symbol' | 'trace' = 'symbol',
): Path | null {
  if (!direction || !Object.hasOwn(walkingPaths, sign.id)) return null;
  const paths = walkingPaths[sign.id];
  const byIndex = (index: number) => {
    const label = sign.branch_labels[index];
    return label && Object.hasOwn(paths, label) ? paths[label] : null;
  };
  if (sign.recommended_branch != null) {
    return sign.branches[sign.recommended_branch] === direction ? byIndex(sign.recommended_branch) : null;
  }
  const eligible = sign.branches.flatMap((branch, index) => branch === direction ? [byIndex(index)] : []);
  if (eligible.length === 1) return eligible[0];
  const first = eligible[0];
  if (!first) return null;
  // For a tie, never draw beyond the point where the mapped routes split.
  // The small symbol keeps the generic first heading; the full-size trace
  // follows every bend of the verified common aisle.
  const same = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1];
  if (!eligible.every(path => path && same(path[0], first[0]) && same(path[1], first[1]))) return null;
  const common: [Point, Point, ...Point[]] = [first[0], first[1]];
  if (view === 'trace') {
    for (let i = 2; i < first.length; i++) {
      if (!eligible.every(path => path?.[i] && same(path[i], first[i]))) break;
      common.push(first[i]);
    }
  }
  return common;
}

export function walkingTraceWithApproach(
  sign: RouteSelection & Pick<JunctionSign, 'arrival_point' | 'decision_point'>,
  direction: Direction | null,
): Path | null {
  const trace = recommendedWalkingPath(sign, direction, 'trace');
  if (!trace || (sign.id !== 'kauppakatu' && sign.id !== 'north-market')) return trace;
  // These two entrances have a straight, verified approach followed by a
  // bend. The long arrow must show the approach too, not just the onward leg.
  const [x, y] = sign.arrival_point;
  const [tx, ty] = trace[0];
  return tx === sign.decision_point[0] && ty === sign.decision_point[1] && (x !== tx || y !== ty)
    ? [sign.arrival_point, ...trace] : trace;
}

function segments(path: Path) {
  return path.slice(1).map(([x, y], i) => {
    const dx = x - path[i][0], dy = y - path[i][1];
    return { dx, dy, length: Math.hypot(dx, dy) };
  });
}

// Preserve map bearings but keep short turns visible in a small square.
export function compactWalkingPath(path: Path): Path {
  const legs: ReturnType<typeof segments> = [];
  for (const leg of segments(path)) {
    const prior = legs.at(-1);
    if (prior && (prior.dx * leg.dx + prior.dy * leg.dy) / (prior.length * leg.length) > 0.966) {
      prior.dx += leg.dx;
      prior.dy += leg.dy;
      prior.length = Math.hypot(prior.dx, prior.dy);
    } else {
      legs.push(leg);
    }
  }
  const points: [Point, Point, ...Point[]] = [[0, 0], [0, 0]];
  for (const [i, { dx, dy, length }] of legs.entries()) {
    const [x, y] = points[i];
    const scale = Math.min(34, Math.max(14, length)) / length;
    points[i + 1] = [x + dx * scale, y + dy * scale];
  }
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const scale = 23 / Math.max(maxX - minX, maxY - minY);
  const fit = ([x, y]: Point): Point => [20 + (x - (minX + maxX) / 2) * scale, 20 + (y - (minY + maxY) / 2) * scale];
  return [fit(points[0]), fit(points[1]), ...points.slice(2).map(fit)];
}

export function mapRouteArrow(path: Path, size: number) {
  const tip = path[path.length - 1];
  const previous = path[path.length - 2];
  const u = tip[0] - previous[0], v = tip[1] - previous[1];
  const ratio = size / Math.hypot(u, v);
  const baseX = tip[0] - u * ratio, baseY = tip[1] - v * ratio;
  const svg = (points: readonly Point[]) => points.map(([x, y]) => `${x},${y}`).join(' ');
  return {
    stem: svg(path),
    head: svg([[baseX - v * ratio * .65, baseY + u * ratio * .65], tip,
      [baseX + v * ratio * .65, baseY - u * ratio * .65]]),
  };
}
