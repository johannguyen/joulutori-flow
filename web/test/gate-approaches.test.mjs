import assert from 'node:assert/strict';
import { test } from 'node:test';
import approaches from '../assets/gate-approaches.json' with { type: 'json' };
import boundary from '../assets/visitor-boundary.json' with { type: 'json' };

test('all four traced walking approaches start at their gate', () => {
  assert.equal(approaches.length, 4);
  assert.deepEqual(approaches.map(route => route.id).sort(), boundary.gates.map(gate => gate.id).sort());
  for (const route of approaches) {
    const { segment: [[x1, y1], [x2, y2]] } = boundary.gates.find(gate => gate.id === route.id);
    assert.deepEqual(route.points[0], [(x1 + x2) / 2, (y1 + y2) / 2]);
    assert(route.points.length >= 2);
    assert(route.description.length > 0);
  }
  assert.equal(approaches.find(route => route.id === 'raatihuone').faceId, 'raatihuone-entry');
  assert.equal(approaches.find(route => route.id === 'southeast').faceId, 'sauna-via-2');
  assert.equal(boundary.gates.find(gate => gate.id === 'north').simulated, false);
});
