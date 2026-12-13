import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrivalSide, groupSigns } from '../src/shared/signApproaches.ts';

test('groups displays by the physical junction but preserves each incoming face', () => {
  const decision_point = [461, 355];
  const south = { id: 'donut-west', display_id: 3, decision_point, arrival_point: [461, 378] };
  const west = { ...south, id: 'donut-west-via-1', arrival_point: [414, 355] };
  const east = { ...south, id: 'donut-west-via-2', arrival_point: [516, 355] };
  const next = { ...west, id: 'central', display_id: 4 };
  assert.deepEqual(groupSigns([south, next, west, east]), [[south, west, east], [next]]);
  assert.deepEqual([south, west, east].map(arrivalSide), ['south', 'west', 'east']);
});
