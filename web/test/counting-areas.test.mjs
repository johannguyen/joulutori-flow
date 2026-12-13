import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { areas } from '../src/features/market-map/areas.ts';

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

const owners = point => areas.flatMap(({ coverage }, i) => contains(coverage, point) ? [i] : []);

test('C1 covers both post-fork aisles at full width without counting them as one road', () => {
  const approach = [
    [0, [[249, 225], [319, 263], [354, 279]]], // the shared approach before J01
    [0, [[352, 299], [345, 321], [334, 341]]], // stall 9 aisle after the fork
    [1, [[372, 303], [373, 330], [392, 356]]], // café-side aisle after the fork
  ];
  for (const [area, stations] of approach) {
    for (const [x, y] of stations) {
      for (const [dx, dy] of [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]]) {
        const point = [x + dx, y + dy];
        assert.ok(contains(outline, point));
        assert.deepEqual(owners(point), [area], point.join(', '));
      }
    }
  }
  assert.deepEqual(owners([228, 402]), [4], 'fountain remains in A5');
  assert.deepEqual(owners([199, 512]), [4], 'stall 24 remains in A5');
  assert.deepEqual(owners([275, 466]), [5], 'central stall row remains under C2');
});

test('the west-side dividers leave no gaps or overlaps inside the venue', () => {
  for (let x = 130.13; x < 430; x += 2) {
    for (let y = 152.29; y < 619; y += 2) {
      const point = [x, y];
      if (!contains(outline, point)) continue;
      assert.equal(owners(point).length, 1, point.join(', '));
    }
  }
});

test('C1 labels and simulated people stay inside their own counting area', () => {
  for (const index of [0, 1, 4]) {
    const { aisles, labelPosition, queueAisle } = areas[index];
    assert.deepEqual(owners(labelPosition), [index]);
    for (const [[ax, ay], [bx, by]] of [...aisles, ...(queueAisle ? [queueAisle] : [])]) {
      for (let j = 0; j <= 10; j++) {
        const offset = queueAisle ? 0 : 3;
        for (const n of [-offset, 0, offset]) {
          const point = [ax + (bx - ax) * j / 10 + n, ay + (by - ay) * j / 10 - n];
          assert.deepEqual(owners(point), [index], point.join(', '));
        }
      }
    }
  }
});
