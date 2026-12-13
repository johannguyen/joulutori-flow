import assert from 'node:assert/strict';
import test from 'node:test';
import { adjustPreview, fitPreview, initialPreview } from '../src/features/monitor-preview/previewGeometry.ts';

const desktop = { width: 1200, height: 800 };
const initial = initialPreview(desktop);

test('the preview moves but cannot be dragged off-screen', () => {
  assert.deepEqual(adjustPreview(initial, 'move', -45, 50, desktop), { ...initial, x: initial.x - 45, y: initial.y + 50 });
  const corner = adjustPreview(initial, 'move', -5000, 5000, desktop);
  assert.equal(corner.x, 8);
  assert.equal(corner.y + corner.height, 792);
});

test('resizing clamps dimensions without moving the top-left corner', () => {
  const moved = adjustPreview(initial, 'move', -250, 30, desktop);
  const grown = adjustPreview(moved, 'resize', 120, 45, desktop);
  assert.deepEqual(grown, { ...moved, width: moved.width + 120, height: moved.height + 45 });
  const bounded = adjustPreview(moved, 'resize', 4000, -4000, desktop);
  assert.equal(bounded.x, moved.x);
  assert.equal(bounded.y, moved.y);
  assert.equal(bounded.width + bounded.x, 1192);
  assert.equal(bounded.height, 190);
});

test('a viewport resize keeps the entire preview inside a phone screen', () => {
  const phone = { width: 360, height: 540 };
  const rect = fitPreview(initial, phone);
  assert.equal(rect.width, 344);
  assert.equal(rect.x, 8);
  assert.ok(rect.height + rect.y <= 532);
  assert.deepEqual(fitPreview(rect, phone), rect);
});
