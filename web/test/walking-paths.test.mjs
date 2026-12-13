import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { roadArrow } from '../src/shared/roadArrows.ts';
import { compactWalkingPath, mapRouteArrow, recommendedWalkingPath, walkingPaths } from '../src/features/market-map/walkingPaths.ts';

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
const obstacles = [
  [[341, 260], [352, 249], [362, 260], [354, 270]],                 // stall 4
  [[283, 342], [320, 297], [338, 312], [306, 357]],                 // stall 9
  [[338, 379], [395, 379], [395, 404], [338, 404]],                 // stall 14
  [[459, 387], [498, 387], [498, 411], [459, 411]],                 // stall 34
  [[385, 263], [523, 292], [509, 345], [376, 315]],                 // donut cafe
];

test('all eight junctions and 21 named routes stay inside the modeled market and clear the main northwest obstacles', () => {
  const anchors = {
    kauppakatu: [367, 289], 'fountain-stall-15': [316, 366], central: [414, 355],
    'donut-east-via-2': [516, 378], 'north-market': [629, 303],
    'sauna-via-2': [681, 514], 'raatihuone-entry': [191, 481], 'stall-47-fork': [533, 322],
  };
  assert.deepEqual(Object.keys(walkingPaths), Object.keys(anchors));
  assert.equal(Object.values(walkingPaths).flatMap(Object.keys).length, 21);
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
      assert.ok(compact.every(point => point.every(value => value >= 8.5 && value <= 31.5)));
      assert.equal(mapRouteArrow(compact, 6).head.split(' ')[1], mapRouteArrow(compact, 6).stem.split(' ').at(-1));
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
  ['0,-1','↑'], ['0,1','↓'], ['-1,0','←'], ['1,0','→'],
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
