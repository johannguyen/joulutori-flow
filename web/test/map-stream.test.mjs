import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connectMapStream, mapSocketUrl } from '../src/live-map/mapStream.ts';
import { decodeMapSnapshot } from '../src/live-map/protocol.ts';

const validSnapshot = {
  revision: 1,
  simulator: true,
  running: true,
  mqtt_connected: true,
  counts: [1, null, null, null, null, null, null, null],
  total: null,
  gate_flow: null,
  opening_queue: null,
  cameras: [{ id: 'west', name: 'West overhead', areas: [0, 1, 4], x: 198, y: 360 }],
  signs: [{ id: 'central', display_id: 4, name: 'Central junction', x: 402, y: 375, branches: ['←', '→'], branch_labels: [null, null], direction: '→', decision_point: [414, 355], arrival_point: [414, 385] }],
};

class TestSocket extends EventTarget {
  readyState = WebSocket.OPEN;
  sent = [];

  receive(data) {
    this.dispatchEvent(new MessageEvent('message', { data }));
  }

  send(data) {
    this.sent.push(data);
  }

  close() {
    this.readyState = WebSocket.CLOSED;
    this.dispatchEvent(new Event('close'));
  }
}

test('map socket uses the current host and the matching secure protocol', () => {
  assert.equal(mapSocketUrl('http://127.0.0.1:7878/junction?id=west'), 'ws://127.0.0.1:7878/ws');
  assert.equal(mapSocketUrl('https://example.test/'), 'wss://example.test/ws');
});

test('rejects invalid snapshots and preserves nullable counts', () => {
  assert.deepEqual(decodeMapSnapshot(JSON.stringify(validSnapshot)), validSnapshot);
  assert.equal(decodeMapSnapshot('broken JSON'), null);
  assert.equal(decodeMapSnapshot(JSON.stringify(validSnapshot) + ' '.repeat(16_384)), null);
  assert.equal(decodeMapSnapshot(new Uint8Array()), null);
  const outOfBounds = { ...validSnapshot, cameras: [{ ...validSnapshot.cameras[0], areas: [8] }] };
  assert.equal(decodeMapSnapshot(JSON.stringify(outOfBounds)), null);
  const unknownDirection = { ...validSnapshot, signs: [{ ...validSnapshot.signs[0], direction: 'right' }] };
  assert.equal(decodeMapSnapshot(JSON.stringify(unknownDirection)), null);
  const offPlateDirection = { ...validSnapshot, signs: [{ ...validSnapshot.signs[0], direction: '↑' }] };
  assert.equal(decodeMapSnapshot(JSON.stringify(offPlateDirection)), null);
});

test('requires a valid snapshot before sending commands and reconnects after an invalid frame', { timeout: 1_000 }, async t => {
  const states = [];
  const first = new TestSocket();
  const second = new TestSocket();
  const recovered = Promise.withResolvers();
  let attempts = 0;
  const stream = connectMapStream('ws://example.test/ws', state => states.push(state), {
    openSocket() {
      if (attempts++ === 0) return first;
      recovered.resolve();
      return second;
    },
    retryDelay: () => 0,
  });
  t.after(() => stream.close());

  stream.sendCommand('start');
  assert.deepEqual(first.sent, []);
  first.receive(JSON.stringify(validSnapshot));
  assert.deepEqual(states.at(-1), { status: 'connected', snapshot: validSnapshot });
  stream.sendCommand('start');
  assert.deepEqual(first.sent, ['{"type":"start"}']);

  first.receive('bad update');
  assert.deepEqual(states.at(-1), { status: 'reconnecting', snapshot: validSnapshot });
  assert.equal(first.readyState, WebSocket.CLOSED);
  stream.sendCommand('stop');
  await recovered.promise;
  assert.deepEqual(second.sent, []);

  // A restarted backend may send a lower revision on the replacement socket.
  const next = { ...validSnapshot, revision: 0 };
  second.receive(JSON.stringify(next));
  assert.deepEqual(states.at(-1), { status: 'connected', snapshot: next });
  first.receive(JSON.stringify(validSnapshot));
  assert.strictEqual(states.at(-1).snapshot.revision, 0);
});

test('closing a stream cancels a queued retry', async () => {
  let opened = 0;
  const socket = new TestSocket();
  const stream = connectMapStream('ws://example.test/ws', () => {}, {
    openSocket() {
      opened++;
      return socket;
    },
    retryDelay: () => 0,
  });
  socket.close();
  stream.close();
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(opened, 1);
});

test('rejects a collapsed junction approach or a display placed on the decision point', () => {
  const sign = validSnapshot.signs[0];
  for (const invalid of [
    { ...sign, arrival_point: sign.decision_point },
    { ...sign, x: sign.decision_point[0], y: sign.decision_point[1] },
  ]) {
    assert.equal(decodeMapSnapshot(JSON.stringify({ ...validSnapshot, signs: [invalid] })), null);
  }
});

test('three named routes can share a recommended first turn', () => {
  const sign = {
    ...validSnapshot.signs[0],
    branches: ['↑', '→', '→'],
    branch_labels: ['Stall 4 road', 'Turn right at stall 14', 'Turn right at stall 34'],
    direction: null,
  };
  const decode = item => decodeMapSnapshot(JSON.stringify({ ...validSnapshot, signs: [item] }));
  assert.deepEqual(decode(sign).signs, [sign]);
  assert.deepEqual(decode({ ...sign, direction: '→' }).signs, [{ ...sign, direction: '→' }]);
  assert.equal(decode({ ...sign, direction: '←' }), null);
  assert.equal(decode({ ...sign, branch_labels: ['Stall 4 road', 'Right', 'Right'] }), null);
  assert.equal(decode({ ...sign, branch_labels: ['Stall 4 road', 'Right'] }), null);
});

test('allows four explicitly named options but rejects a fifth', () => {
  const sign = {
    ...validSnapshot.signs[0],
    branches: ['↑', '←', '←', '↖'],
    branch_labels: ['Right aisle', 'Stall 14', 'Far left: stall 9', 'Stall 4'],
    direction: null,
  };
  const decode = item => decodeMapSnapshot(JSON.stringify({ ...validSnapshot, signs: [item] }));
  assert.deepEqual(decode(sign).signs, [sign]);
  assert.equal(decode({ ...sign, branches: [...sign.branches, '↑'], branch_labels: [...sign.branch_labels, 'Extra'] }), null);
});

test('validates independent route readings and the exact recommended branch', () => {
  const sign = {
    ...validSnapshot.signs[0],
    id: 'fountain-stall-15',
    branches: ['↑', '→', '→'],
    branch_labels: ['Stall 4 road', 'Turn at stall 14', 'Turn at stall 34'],
    direction: '→',
    recommended_branch: 2,
    route_counts: [12, 5, 1],
  };
  const decode = item => decodeMapSnapshot(JSON.stringify({ ...validSnapshot, signs: [item] }));
  assert.deepEqual(decode(sign).signs, [sign]);
  for (const bad of [
    { ...sign, recommended_branch: 0 },
    { ...sign, recommended_branch: 3 },
    { ...sign, direction: null },
    { ...sign, route_counts: [12, 1] },
    { ...sign, route_counts: [12, -1, 1] },
  ]) assert.equal(decode(bad), null);
});

test('failover drops the old snapshot and sends commands only to the new backend', async t => {
  const first = new TestSocket(), second = new TestSocket();
  const recovered = Promise.withResolvers();
  let selected = 'rust';
  const states = [];
  const stream = connectMapStream(() => `ws://market.test/backend/${selected}/ws`, state => states.push(state), {
    openSocket(url) {
      if (url.includes('/rust/')) return first;
      assert.match(url, /\/dotnet\/ws$/);
      recovered.resolve();
      return second;
    },
    onConnectionFailure() {
      selected = 'dotnet';
      return true;
    },
    retryDelay: () => 0,
  });
  t.after(() => stream.close());
  first.receive(JSON.stringify(validSnapshot));
  first.close();
  assert.deepEqual(states.at(-1), { status: 'reconnecting', snapshot: null });
  stream.sendCommand('start');
  await recovered.promise;
  assert.deepEqual(second.sent, []);
  second.receive(JSON.stringify({ ...validSnapshot, revision: 0 }));
  stream.sendCommand('start');
  assert.deepEqual(first.sent, []);
  assert.deepEqual(second.sent, ['{"type":"start"}']);
});
