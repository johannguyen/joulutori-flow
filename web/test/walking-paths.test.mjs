import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { roadArrow } from '../src/shared/roadArrows.ts';
import { compactWalkingPath, mapRouteArrow, recommendedWalkingPath, walkingPaths, walkingTraceWithApproach } from '../src/features/market-map/walkingPaths.ts';

const outline = JSON.parse(readFileSync(new URL('../assets/visitor-boundary.json', import.meta.url))).outline;

function inside([x, y], ring) {
  let result = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) result = !result;
  }
  return result;
}

// Approximate footprints read from the bundled illustration. The assertions
// catch any straight-line shortcut through the main northwest obstacles.
const j08Stalls = [
  [[531, 395], [556, 388], [561, 403], [566, 411], [562, 415], [538, 420]], // stall 45
  [[531, 378], [539, 352], [562, 363], [557, 378], [559, 386], [547, 386]], // stall 46
  [[548, 338], [574, 319], [591, 344], [566, 362], [554, 355], [554, 348]], // stall 47
  [[592, 313], [624, 315], [623, 343], [590, 343], [587, 330]],             // stall 48
  [[513, 289], [526, 274], [533, 272], [551, 292], [528, 309]],             // stall 53
];

const obstacles = [
  ...j08Stalls,
  [[341, 260], [352, 249], [362, 260], [354, 270]],                 // stall 4
  [[283, 342], [320, 297], [338, 312], [306, 357]],                 // stall 9
  [[338, 379], [395, 379], [395, 404], [338, 404]],                 // stall 14
  [[459, 387], [498, 387], [498, 411], [459, 411]],                 // stall 34
  [[385, 263], [523, 292], [509, 345], [376, 315]],                 // donut cafe
];

test('all eight junctions and 23 named routes stay inside the modeled market and clear the modeled stall footprints', () => {
  const anchors = {
    kauppakatu: [367, 289], 'fountain-stall-15': [316, 366], central: [414, 355],
    'donut-east-via-2': [516, 378], 'north-market': [629, 303],
    'sauna-via-2': [681, 514], 'raatihuone-entry': [191, 481], 'stall-47-fork': [533, 322],
  };
  assert.deepEqual(Object.keys(walkingPaths), Object.keys(anchors));
  assert.equal(Object.values(walkingPaths).flatMap(Object.keys).length, 23);
  for (const [id, routes] of Object.entries(walkingPaths)) {
    for (const [name, path] of Object.entries(routes)) {
      assert.deepEqual(path[0], anchors[id], `${id} ${name}`);
      for (let i = 1; i < path.length; i++) {
        const [ax, ay] = path[i - 1], [bx, by] = path[i];
        const steps = Math.ceil(Math.hypot(ax - bx, ay - by));
        assert.ok(steps > 0, name);
        for (let j = 0; j <= steps; j++) {
          const point = [ax + (bx - ax) * j / steps, ay + (by - ay) * j / steps];
          assert.ok(inside(point, outline), `${name} outside the market at ${point}`);
          assert.ok(obstacles.every(obstacle => !inside(point, obstacle)), `${name} crosses a footprint at ${point}`);
        }
      }
      const compact = compactWalkingPath(path);
      assert.ok(compact.every(point => point.every(Number.isFinite)));
      assert.ok(compact.every(point => point.every(value => value >= 8.5 - 1e-8 && value <= 31.5 + 1e-8)));
      for (const [candidate, size] of [[path, 8], [compact, 6]]) {
        const { stem, head } = mapRouteArrow(candidate, size);
        const [prev, tip] = parsePoints(stem).slice(-2);
        const [leftWing, arrowTip, rightWing] = parsePoints(head);
        assert.deepEqual(arrowTip, tip, `${id}: ${name} ends on its traced aisle`);
        for (const [x, y] of [leftWing, rightWing]) {
          assert.ok((tip[0] - x) * (tip[0] - prev[0]) + (tip[1] - y) * (tip[1] - prev[1]) > 0,
            `${id}: ${name} arrowhead must point forward along the exit`);
        }
      }
    }
  }
});

const j01 = { id: 'kauppakatu', branches: ['→', '↑', '↑'], branch_labels: ['Stall 9', 'Stall 14', 'Stall 34'] };
const j02 = {
  id: 'fountain-stall-15', branches: ['↑', '→', '→'],
  branch_labels: ['Stall 4 road', 'Turn at stall 14', 'Turn at stall 34'],
};

test('J01 to stall 14 draws a horizontal segment then a down arrow on the map', () => {
  const path = recommendedWalkingPath({ ...j01, recommended_branch: 1 }, '↑');
  const [a, b, c] = compactWalkingPath(path);
  assert.ok(b[0] > a[0]);
  assert.equal(b[1], a[1]);
  assert.equal(c[0], b[0]);
  assert.ok(c[1] > b[1]);
  assert.notDeepEqual(path, recommendedWalkingPath({ ...j01, recommended_branch: 2 }, '↑'));
});

test('near ties show only the shared mapped segment, and unverified or neutral routes get no arrow', () => {
  assert.deepEqual(recommendedWalkingPath(j02, '→'), [[316, 366], [405, 366]]);
  assert.equal(recommendedWalkingPath(j01, null), null);
  assert.equal(recommendedWalkingPath({ ...j01, id: 'unknown' }, '↑'), null);
  assert.equal(recommendedWalkingPath({ ...j01, recommended_branch: 0 }, '↑'), null);
  assert.equal(recommendedWalkingPath({ ...j01, branch_labels: ['unknown', 'Stall 14', 'Stall 34'] }, '→'), null);
});

const journey = JSON.parse(readFileSync(new URL('./fixtures/gate-journeys.json', import.meta.url)));
const boundary = JSON.parse(readFileSync(new URL('../assets/visitor-boundary.json', import.meta.url)));
const glyphForVector = new Map([
  ['0,-1','↑'], ['0,1','↓'], ['-1,0','←'], ['1,0','→'], ['-1,-1','↖'],
]);
const parsePoints = s => s.split(' ').map(point => point.split(',').map(Number));

function strokeDirections(stem) {
  const points = parsePoints(stem);
  return points.slice(1).map(([x, y], i) => {
    return glyphForVector.get(String([Math.sign(x - points[i][0]), Math.sign(y - points[i][1])]));
  }).join('');
}

function alongGate(point, [a, b]) {
  const cross = (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]);
  return cross === 0 && point.every((x, i) => x >= Math.min(a[i], b[i]) && x <= Math.max(a[i], b[i]));
}

for (const [gateId, stops] of Object.entries(journey.gates)) {
  test(`Linked walks and every sign choice from the ${gateId} gate`, () => {
    const gate = boundary.gates.find(gate => gate.id === gateId);
    assert.ok(alongGate(stops[0].walk[0], gate.segment), 'start at the actual gate');
    for (const [index, { sign: id, walk, take }] of stops.entries()) {
      const expected = journey.signs[id];
      assert.deepEqual(walk.at(-1), expected.arrival, 'approach the face from the correct side');
      const [decision] = Object.values(walkingPaths[id])[0];
      if (take) assert.deepEqual(walkingPaths[id][take].at(-1), stops[index + 1].walk[0], 'follow an actual connection');
      const approach = [...walk, decision];
      for (let i = 1; i < approach.length; i++) {
        const [ax, ay] = approach[i - 1], [bx, by] = approach[i];
        const steps = Math.ceil(Math.hypot(ax - bx, ay - by));
        for (let j = 1; j <= steps; j++) {
          const point = [ax + (bx - ax) * j / steps, ay + (by - ay) * j / steps];
          assert.ok(inside(point, outline), `${id} walk exits boundary at ${point}`);
          assert.ok(obstacles.every(obstacle => !inside(point, obstacle)), `${id} walk crosses stall at ${point}`);
        }
      }
      const sign = { id, branches: expected.choices.map(([, cue]) => cue[0]), branch_labels: expected.choices.map(([label]) => label) };
      assert.deepEqual(Object.keys(walkingPaths[id]), sign.branch_labels);
      for (const [branch, [label, cue, pass = 0]] of expected.choices.entries()) {
        const path = recommendedWalkingPath({ ...sign, recommended_branch: branch }, cue[0]);
        assert.equal(path, walkingPaths[id][label], 'display the mapped path for the winning branch');
        const monitor = roadArrow(id, cue[0], label);
        assert.equal(monitor ? strokeDirections(monitor.stem) : cue[0], cue, `${id}: ${label} monitor`);
        assert.equal(Number(Boolean(monitor?.crossing)), pass, `${id}: ${label} passed intersections`);

        // Compare the physical screen's first move to the aisle relative to
        // the visitor. J01's small horizontal offset on the drawn map is not
        // a turn instruction: both southbound routes take its next segment.
        const firstMove = id === 'kauppakatu' && cue[0] === '↑' ? 1 : 0;
        const [a, b] = path.slice(firstMove, firstMove + 2);
        const dx = b[0] - a[0], dy = b[1] - a[1];
        const fx = decision[0] - expected.arrival[0], fy = decision[1] - expected.arrival[1];
        const cross = fx * dy - fy * dx;
        const dot = fx * dx + fy * dy;
        const angle = Math.atan2(cross, dot);
        if (cue[0] === '→') assert.ok(angle > 0, `${id}: ${label} must be on the visitor's right`);
        if (cue[0] === '←') assert.ok(angle < 0, `${id}: ${label} must be on the visitor's left`);
        if (cue[0] === '↑') assert.ok(Math.abs(angle) < Math.PI / 3, `${id}: ${label} must go forward`);
        if (cue[0] === '↖') assert.ok(angle < 0 && dot > 0, `${id}: ${label} must go forward-left`);
      }
    }
  });
}

function distanceToFootprint([x, y], ring) {
  if (inside([x, y], ring)) return 0;
  return Math.min(...ring.map(([ax, ay], index) => {
    const [bx, by] = ring[(index + 1) % ring.length];
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
  }));
}

test('J08 right uses the open aisle north of stall 47 and never the stall 45/46 gap', () => {
  const path = walkingPaths['donut-east-via-2']['Right aisle'];
  assert.deepEqual(path.slice(-4), [[533, 322], [555, 320], [577, 308], [613, 309]]);
  const oldShortcut = [551, 387];
  assert.ok(j08Stalls.some(stall => distanceToFootprint(oldShortcut, stall) < 4));
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1], [bx, by] = path[i];
    const steps = Math.ceil(Math.hypot(ax - bx, ay - by) * 2);
    for (let j = 0; j <= steps; j++) {
      const point = [ax + (bx - ax) * j / steps, ay + (by - ay) * j / steps];
      assert.ok(obstacles.every(stall => distanceToFootprint(point, stall) >= 4),
        `J08 route leaves its traced aisle clearance at ${point}`);
    }
  }
  assert.equal(strokeDirections(roadArrow('donut-east-via-2', '↑', 'Right aisle').stem), '↑→');
});

test('all eight monitors are visible on the modeled approach and before the decision point', () => {
  for (const [id, { arrival, mount }] of Object.entries(journey.signs)) {
    const [decision] = Object.values(walkingPaths[id])[0];
    const [ax, ay] = arrival;
    const dx = decision[0] - ax, dy = decision[1] - ay;
    const len = Math.hypot(dx, dy);
    const mx = mount[0] - ax, my = mount[1] - ay;
    const distanceBeforeTurn = len - (dx * mx + dy * my) / len;
    assert.ok(distanceBeforeTurn >= 6 && distanceBeforeTurn <= len, `${id} monitor must precede turn`);
    for (const [from, to] of [[arrival, mount], [mount, decision]]) {
      const [x0, y0] = from, [x1, y1] = to;
      const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
      for (let i = 0; i <= steps; i++) {
        const point = [x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps];
        assert.ok(inside(point, outline), `${id} sightline exits boundary at ${point}`);
        assert.ok(obstacles.every(stall => !inside(point, stall)), `${id} monitor is occluded at ${point}`);
      }
    }
  }
});

test('J14 routes only to the four western stalls, never back into the stall ring', () => {
  const id = 'stall-47-fork';
  const all = walkingPaths[id];
  assert.deepEqual(Object.keys(all), ['Stall 34', 'Stall 14', 'Stall 9', 'Stall 4']);
  for (const path of Object.values(all)) {
    assert.ok(path.slice(1).every(([x], i) => x <= path[i][0]), 'no eastward turn through stall 47');
    assert.ok(path.at(-1)[0] < path[0][0]);
  }
  assert.equal(new Set(Object.values(all).map(path => JSON.stringify(path.at(-1)))).size, 4);
  const sign = { id, branches: ['↖', '↖', '↖', '↖'], branch_labels: Object.keys(all) };
  assert.deepEqual(recommendedWalkingPath(sign, '↖'), [[533, 322], [526, 334]]);
});

test('J01 map trace to stall 9 bends down the aisle and around the stall instead of pointing across it', () => {
  const path = recommendedWalkingPath({ ...j01, recommended_branch: 0 }, '→', 'trace');
  const [start, bend] = path;
  const tip = path.at(-1), before = path.at(-2);
  assert.ok(bend[0] < start[0]);
  assert.ok(tip[1] > start[1] + 45);
  assert.ok(tip[0] < before[0] && tip[1] > before[1]);
  assert.deepEqual(tip, [331, 344]);
  assert.deepEqual(parsePoints(mapRouteArrow(path, 8).stem), path);
});

test('J08 map trace follows the curved shared aisle until it splits toward stalls 14 and 9', () => {
  const j08 = {
    id: 'donut-east-via-2',
    branches: ['↑', '←', '←', '↖'],
    branch_labels: ['Right aisle', 'Stall 14', 'Far left: stall 9', 'Stall 4'],
  };
  const shared = [[516, 378], [495, 369], [473, 361], [448, 356], [419, 353]];
  const near = recommendedWalkingPath({ ...j08, recommended_branch: 1 }, '←', 'trace');
  const far = recommendedWalkingPath({ ...j08, recommended_branch: 2 }, '←', 'trace');
  const tie = recommendedWalkingPath(j08, '←', 'trace');
  assert.deepEqual(near.slice(0, shared.length), shared);
  assert.deepEqual(far.slice(0, shared.length), shared);
  assert.deepEqual(tie, shared);
  assert.deepEqual(recommendedWalkingPath(j08, '←'), shared.slice(0, 2));
  assert.ok(near.at(-1)[1] > tie.at(-1)[1], 'stall 14 branches south');
  assert.ok(far.at(-1)[1] < tie.at(-1)[1], 'stall 9 curves back north');
  assert.notDeepEqual(near.at(-1), far.at(-1));
});

test('J01 hover includes the entrance and the turn even when the two forward routes tie', () => {
  const incoming = { ...j01, arrival_point: [366, 274], decision_point: [367, 289] };
  assert.deepEqual(walkingTraceWithApproach(incoming, '↑'), [[366, 274], [367, 289], [375, 289], [375, 357]]);
  const stall9 = walkingTraceWithApproach({ ...incoming, recommended_branch: 0 }, '→');
  assert.deepEqual(stall9.slice(0, 3), [[366, 274], [367, 289], [357, 291]]);
  assert.deepEqual(stall9.at(-1), [331, 344]);
  assert.equal(walkingTraceWithApproach(incoming, null), null);
});

test('J09 hover leads in from the north gate and follows curved paths around the stall rows', () => {
  const j09 = {
    id: 'north-market', branches: ['→', '←'], branch_labels: ['Right aisle', 'Left aisle'],
    arrival_point: [629, 269], decision_point: [629, 303],
  };
  const west = walkingTraceWithApproach({ ...j09, recommended_branch: 0 }, '→');
  const east = walkingTraceWithApproach({ ...j09, recommended_branch: 1 }, '←');
  for (const path of [west, east]) {
    assert.deepEqual(path.slice(0, 2), [[629, 269], [629, 303]]);
    assert.ok(path[2][0] !== 629 && path.at(-1)[1] > 303);
    assert.ok(path.every(point => containsPointInVenue(point)));
  }
  assert.deepEqual(west.at(-1), [571, 309]);
  assert.deepEqual(east.at(-1), [673, 356]);
});

function containsPointInVenue(point) {
  return inside(point, outline) && obstacles.every(stall => !inside(point, stall));
}
