import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { areas, cameraForMap } from '../src/features/market-map/areas.ts';

const { outline } = JSON.parse(readFileSync(new URL('../assets/visitor-boundary.json', import.meta.url), 'utf8'));

function contains(points, [x, y]) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) {
      inside = !inside;
    }
  }
  return inside;
}

const owners = point => areas.flatMap(({ coverage }, i) => coverage && contains(coverage, point) ? [i] : []);

test('A1 covers the stall 1–9 aisle and does not absorb the café frontage', () => {
  for (const [x, y] of [[188, 193], [249, 226], [313, 257], [348, 307], [335, 338]]) {
    for (const [dx, dy] of [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]]) {
      const point = [x + dx, y + dy];
      assert.ok(contains(outline, point));
      assert.deepEqual(owners(point), [0], point.join(', '));
    }
  }
  for (const point of [[410, 318], [212, 318]]) {
    assert.ok(contains(outline, point));
    assert.deepEqual(owners(point), [], point.join(', '));
  }
  assert.deepEqual(owners([228, 402]), [4], 'fountain remains in A5');
  assert.deepEqual(owners([199, 512]), [4], 'stall 24 remains in A5');
  assert.deepEqual(owners([418, 462]), [5], 'central aisle remains under C2');
});

test('C1 shows the café frontage as a separate area without moving its telemetry index', () => {
  const west = { id: 'west', name: 'West overhead', areas: [0, 1, 4], x: 198, y: 360 };
  assert.deepEqual(cameraForMap(west).areas, [0, 1, 4]);
  assert.deepEqual(west.areas, [0, 1, 4]);
  assert.ok(areas[1].coverage);
  for (const point of [[373, 303], [373, 330], [390, 340], [490, 350]]) {
    assert.deepEqual(owners(point), [1]);
  }
  for (const point of areas[1].queueAisle) assert.deepEqual(owners(point), [1]);
  assert.equal(areas.length, 8);
});

test('west-side counting zones do not overlap and counted dots stay in their zone', () => {
  for (let x = 130.13; x < 430; x += 2) {
    for (let y = 152.29; y < 619; y += 2) {
      const point = [x, y];
      if (!contains(outline, point)) continue;
      assert.ok(owners(point).length <= 1, point.join(', '));
    }
  }
  for (const index of [0, 1, 4]) {
    const { aisles, labelPosition } = areas[index];
    assert.deepEqual(owners(labelPosition), [index]);
    for (const [[ax, ay], [bx, by]] of aisles) {
      for (let j = 0; j <= 10; j++) {
        for (const offset of [-3, 0, 3]) {
          const point = [ax + (bx - ax) * j / 10 + offset, ay + (by - ay) * j / 10 - offset];
          assert.deepEqual(owners(point), [index], point.join(', '));
        }
      }
    }
  }
});

test('A1 reaches the stall fronts without absorbing the next aisle or junction', () => {
  for (const point of [[211,188], [223,223], [253,243], [303,233], [332,317]]) {
    assert.ok(contains(outline, point));
    assert.deepEqual(owners(point), [0], point.join(', '));
  }
  for (const point of [[410,318], [486,309]]) {
    assert.deepEqual(owners(point), [], point.join(', '));
  }
});

test('the C2 overlay covers three distinct walking zones, not large rectangles over stalls', () => {
  const anchors = [
    [2, [[629, 269], [605, 297], [665, 337]]], // A3, north gate and aisle branches
    [5, [[410, 395], [418, 462], [355, 592]]], // A6, central and southern aisle
    [6, [[513, 407], [595, 484], [657, 529]]], // A7, stalls 34–46 aisle
  ];
  for (const [area, corridor] of anchors) {
    for (const [x, y] of corridor) {
      for (const [dx, dy] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) {
        const point = [x + dx, y + dy];
        assert.ok(contains(outline, point));
        assert.deepEqual(owners(point), [area], point.join(', '));
      }
    }
  }
  for (const point of [[486, 309], [372, 461], [320, 542], [585, 391], [645, 562]]) {
    assert.deepEqual(owners(point), [], point.join(', '));
  }
});

test('central coverage does not overlap adjacent areas and its simulated dots stay within it', () => {
  for (let x = 245.17; x < 705; x += 2) {
    for (let y = 250.31; y < 619; y += 2) {
      const point = [x, y];
      if (!contains(outline, point)) continue;
      assert.ok(owners(point).length <= 1, point.join(', '));
    }
  }
  for (const index of [2, 5, 6]) {
    const { aisles, labelPosition } = areas[index];
    assert.deepEqual(owners(labelPosition), [index]);
    for (const [[ax, ay], [bx, by]] of aisles) {
      for (let j = 0; j <= 10; j++) {
        for (const offset of [-3, 0, 3]) {
          const point = [ax + (bx - ax) * j / 10 + offset, ay + (by - ay) * j / 10 - offset];
          assert.deepEqual(owners(point), [index], point.join(', '));
        }
      }
    }
  }
});

test('A6 meets A5 across the aisle north of stalls 14 and 15, with no gap or overlap', () => {
  const a5 = areas[4].coverage;
  const a6 = areas[5].coverage;
  const edge = [[348, 372], [324, 380]];
  const edges = polygon => polygon.map((point, i) => [point, polygon[(i + 1) % polygon.length]]);
  assert.ok(edges(a5).some(pair => JSON.stringify(pair) === JSON.stringify(edge)));
  assert.ok(edges(a6).some(pair => JSON.stringify(pair) === JSON.stringify([...edge].reverse())));
  for (const y of [373, 375, 377, 379]) {
    const x = 348 - 3 * (y - 372);
    assert.deepEqual(owners([x - 0.1, y]), [4]);
    assert.deepEqual(owners([x + 0.1, y]), [5]);
  }
});

test('A7 serves the fronts of stalls 34–46 without extending into the sauna approach', () => {
  const fronts = {
    34: [499, 398], 35: [505, 421], 36: [526, 454], 37: [548, 486],
    38: [575, 506], 39: [613, 520], 40: [646, 531], 41: [648, 504],
    42: [623, 494], 43: [580, 471], 44: [553, 445], 45: [533, 410], 46: [531, 371],
  };
  for (const [stall, point] of Object.entries(fronts)) {
    assert.deepEqual(owners(point), [6], `stall ${stall} front`);
  }
  for (const point of [[633, 562], [657, 562], [542, 550], [581, 573]]) {
    assert.ok(!owners(point).includes(6), `outside A7 at ${point.join(', ')}`);
  }
});

test('A2 shares exact walkable edges with A1, A3, A5, A6 and A7', () => {
  const edges = polygon => polygon.map((point, i) => [point, polygon[(i + 1) % polygon.length]]);
  const cafeEdges = edges(areas[1].coverage);
  for (const neighbor of [0, 2, 4, 5, 6]) {
    const neighborEdges = new Set(edges(areas[neighbor].coverage).map(edge => JSON.stringify(edge)));
    const shared = cafeEdges.filter(([a, b]) => neighborEdges.has(JSON.stringify([b, a])));
    assert.ok(shared.length > 0, `A2 must touch A${neighbor + 1}`);
    for (const [[ax, ay], [bx, by]] of shared) {
      const length = Math.hypot(bx - ax, by - ay);
      const nx = (by - ay) / length * 0.1;
      const ny = (ax - bx) / length * 0.1;
      for (const fraction of [0.2, 0.5, 0.8]) {
        const x = ax + (bx - ax) * fraction;
        const y = ay + (by - ay) * fraction;
        const sides = [owners([x + nx, y + ny]), owners([x - nx, y - ny])];
        assert.deepEqual(sides.sort(), [[1], [neighbor]].sort(), `A2/A${neighbor + 1} at ${x},${y}`);
      }
    }
  }
  for (const point of [[367, 289], [392, 356], [405, 364], [460, 365], [499, 354], [512, 337]]) {
    assert.ok(contains(outline, point));
    assert.deepEqual(owners(point), [1], point.join(', '));
  }
  for (const point of [[410, 318], [460, 328], [486, 309], [499, 337]]) {
    assert.deepEqual(owners(point), [], point.join(', '));
  }
});

test('entrance dots stay in the four areas immediately inside the active gates', () => {
  for (const [area, gate] of [[0, [173, 181]], [4, [171, 505.5]], [7, [938, 589.5]], [2, [631.5, 252]]]) {
    const [[ax, ay], [bx, by]] = areas[area].entranceAisle;
    assert.ok(Math.hypot(ax - gate[0], ay - gate[1]) < 15);
    for (let i = 0; i <= 10; i++) {
      const point = [ax + (bx - ax) * i / 10, ay + (by - ay) * i / 10];
      assert.ok(contains(outline, point), point.join(', '));
      assert.deepEqual(owners(point), [area], point.join(', '));
    }
  }
});
