import assert from 'node:assert/strict';
import test from 'node:test';
import { crowdShareBand } from '../src/features/market-map/cameraOccupancy.ts';

test('area colors use the whole-market share, not headcount alone', () => {
  assert.equal(crowdShareBand(8, 100), 'lower');
  assert.equal(crowdShareBand(8, 80), 'moderate');
  assert.equal(crowdShareBand(8, 32), 'higher');
  assert.equal(crowdShareBand(24, 100), 'moderate');
  assert.equal(crowdShareBand(25, 100), 'higher');
});

test('missing readings stay uncolored by traffic and a known empty market is lower', () => {
  assert.equal(crowdShareBand(0, 0), 'lower');
  assert.equal(crowdShareBand(0, 80), 'lower');
  assert.equal(crowdShareBand(8, null), 'unknown');
  assert.equal(crowdShareBand(null, 80), 'unknown');
  assert.equal(crowdShareBand(9, 8), 'unknown');
});
