import assert from 'node:assert/strict';
import { test } from 'node:test';
import { roadArrow } from '../src/shared/roadArrows.ts';

const vector = ([x, y], [nextX, nextY]) => [Math.sign(nextX - x), Math.sign(nextY - y)];
const headings = { '→': [1, 0], '←': [-1, 0], '↑': [0, -1], '↓': [0, 1] };
const points = value => value.split(' ').map(point => point.split(',').map(Number));

test('road-style arrows start with the listed turn and follow the planned bends', () => {
  for (const [id, label, sequence] of [
    ['fountain-stall-15', 'Turn at stall 14', ['→', '↓']],
    ['fountain-stall-15', 'Turn at stall 34', ['→', '↓', '→', '↓']],
    ['kauppakatu', 'Stall 14', ['↑', '→']],
    ['kauppakatu', 'Stall 34', ['↑', '→']],
    ['central', 'Stall 4', ['←', '↑']],
    ['donut-east-via-2', 'Right aisle', ['↑', '→']],
    ['donut-east-via-2', 'Far left: stall 9', ['←', '↑']],
  ]) {
    const drawing = roadArrow(id, sequence[0], label);
    assert.ok(drawing, label);
    const stem = points(drawing.stem);
    const head = points(drawing.head);
    assert.deepEqual(stem.slice(1).map((next, index) => vector(stem[index], next)), sequence.map(turn => headings[turn]));
    assert.deepEqual(head[1], stem.at(-1), 'the arrow tip follows the final segment');
  }
});

test('plain and unexpected routes retain their normal first-turn glyphs', () => {
  assert.equal(roadArrow('kauppakatu', '↑', null), null);
  assert.equal(roadArrow('fountain-stall-15', '←', 'Turn at stall 14'), null);
  assert.equal(roadArrow('sauna-via-2', '→', 'Right aisle'), null);
  assert.equal(roadArrow('central', '←', null), null);
  assert.equal(roadArrow('__proto__', '→', 'constructor'), null);
});

test('J01 distinguishes the first right from the right after one junction', () => {
  const first = roadArrow('kauppakatu', '↑', 'Stall 14');
  const later = roadArrow('kauppakatu', '↑', 'Stall 34');
  assert.equal(first.crossing, undefined);
  const [a, b] = points(later.crossing);
  const [start, bend] = points(later.stem);
  assert.equal(start[0], bend[0]);
  assert.ok(a[0] < start[0] && b[0] > start[0]);
  assert.ok(a[1] === b[1] && a[1] > bend[1] && a[1] < start[1]);
});
