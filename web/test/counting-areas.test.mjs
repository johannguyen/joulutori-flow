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

test('C1 dividers keep the fountain and nearby stalls in their respective areas', () => {
  const anchors = [
    [0, [238, 195]],  // stall 2
    [0, [164, 345]],  // stall 12
    [1, [298, 218]],  // stall 3
    [1, [287, 280]],  // stall 8
    [4, [228, 402]],  // fountain
    [4, [199, 512]],  // stall 24
    [5, [275, 466]],  // stall 17
  ];
  for (const [area, point] of anchors) {
    assert.equal(contains(outline, point), true);
    assert.deepEqual(areas.flatMap(({ coverage }, i) => contains(coverage, point) ? [i] : []), [area]);
  }
});

test('the west-side dividers leave no gaps or overlaps inside the venue', () => {
  for (let x = 130.13; x < 430; x += 2) {
    for (let y = 152.29; y < 619; y += 2) {
      const point = [x, y];
      if (!contains(outline, point)) continue;
      assert.equal(areas.filter(({ coverage }) => contains(coverage, point)).length, 1, point.join(', '));
    }
  }
});
