import assert from 'node:assert/strict';
import test from 'node:test';
import { mapArrowRotation } from '../src/shared/signApproaches.ts';

function rotate([x, y], radians) {
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return [x * cos - y * sin, x * sin + y * cos];
}

function closeTo(actual, expected) {
  assert.ok(actual.every((value, i) => Math.abs(value - expected[i]) < 1e-10),
    `${actual} does not match ${expected}`);
}

test('J01 forward points down the map along the visitor approach, not up', () => {
  const rotation = mapArrowRotation({ arrival_point: [366, 274], decision_point: [367, 289] });
  const length = Math.hypot(1, 15);
  closeTo(rotate([0, -1], rotation), [1 / length, 15 / length]);
  closeTo(rotate([1, 0], rotation), [-15 / length, 1 / length]);
});

test('the map rotates every segment of a visitor-facing turn in the same frame', () => {
  const rotation = mapArrowRotation({ arrival_point: [727, 514], decision_point: [681, 514] });
  closeTo(rotate([0, -1], rotation), [-1, 0]);
  closeTo(rotate([-1, 0], rotation), [0, 1]);
  closeTo(rotate([1, 0], rotation), [0, -1]);
});

test('a northbound approach leaves the monitor glyph upright on the map', () => {
  const rotation = mapArrowRotation({ arrival_point: [414, 385], decision_point: [414, 355] });
  closeTo(rotate([0, -1], rotation), [0, -1]);
});
