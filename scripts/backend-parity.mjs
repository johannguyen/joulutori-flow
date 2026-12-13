import assert from 'node:assert/strict';

const gateway = process.env.COMPARE_URL ?? 'http://127.0.0.1:7880';
const rust = process.env.RUST_URL ?? `${gateway}/backend/rust`;
const dotnet = process.env.DOTNET_URL ?? `${gateway}/backend/dotnet`;

async function request(base, path, init) {
  return fetch(base + path, { ...init, signal: AbortSignal.timeout(10_000) });
}

async function until(read, timeout = 20_000) {
  const deadline = Date.now() + timeout;
  let last;
  while (Date.now() < deadline) {
    try {
      last = await read();
      if (last) return last;
    } catch (error) { last = error; }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw Error('Timed out waiting for backends: ' + last);
}

async function json(base, path, init) {
  const result = await request(base, path, init);
  assert.equal(result.status, 200, `${base}${path}`);
  return result.json();
}

await Promise.all([rust, dotnet].map(base =>
  until(async () => (await json(base, '/api/simulator')).mqtt_connected)));

const frames = [0, 1, 4, 10, 11, 20, 30, 45, 59, 70, 91, 120, 200, 300, 450, 1800];
for (const frame of frames) {
  const path = `/api/simulator/${frame}`;
  assert.deepEqual(await json(dotnet, path), await json(rust, path), `preview frame ${frame}`);
}
for (const base of [rust, dotnet]) {
  const opening = await json(base, '/api/simulator/0');
  const arrivals = await json(base, '/api/simulator/1');
  assert.equal(opening.total, 0);
  assert.equal(arrivals.gate_flow.entered, 11);
  assert.equal(arrivals.gate_flow.exited, 0);
  assert.deepEqual(arrivals.counts, arrivals.entrance_counts);
  let prior = await json(base, '/api/simulator/15');
  for (let frame = 16; frame <= 60; frame++) {
    const current = await json(base, `/api/simulator/${frame}`);
    const entered = current.gate_flow.entered - prior.gate_flow.entered;
    const exited = current.gate_flow.exited - prior.gate_flow.exited;
    assert.ok(entered >= 10 && entered <= 15, `frame ${frame}: ${entered} arrivals`);
    assert.ok(exited >= 10 && exited <= 15, `frame ${frame}: ${exited} departures`);
    assert.equal(current.total, current.gate_flow.entered - current.gate_flow.exited);
    assert.equal(current.total, current.counts.reduce((sum, count) => sum + count, 0));
    prior = current;
  }
}
for (const path of ['/api/simulator/1801', '/api/simulator/-1', '/api/demo/nope']) {
  assert.equal((await request(dotnet, path)).status, (await request(rust, path)).status);
}
const post = body => ({ method: 'POST', body });
for (const layout of ['cross', 'tee', 'straight']) {
  const [reference, port] = await Promise.all([rust, dotnet].map(base => request(base, '/api/demo/' + layout).then(r => r.text())));
  assert.equal(port, reference);
  assert.deepEqual(await json(dotnet, '/api/detect', post(port)), await json(rust, '/api/detect', post(reference)));
}
assert.equal((await request(dotnet, '/api/detect', post('bad mask'))).status, 400);
for (const body of ['15,4,0\n1,1,0\nfresh', '10,9\n1,1\nfresh', '1,10\n1,1\nstale', '1,10\n1,invalid\nfresh']) {
  assert.deepEqual(await json(dotnet, '/api/route', post(body)), await json(rust, '/api/route', post(body)));
}
assert.deepEqual(await json(dotnet, '/api/counts'), await json(rust, '/api/counts'));
if (process.env.RUST_URL === undefined && process.env.DOTNET_URL === undefined)
  assert.match(await (await request(gateway, '/')).text(), /<meta name="joulutori-compare"/);

const sockets = [rust, dotnet].map(base => new WebSocket(base.replace(/^http/, 'ws') + '/ws'));
const states = [null, null];
for (const [i, socket] of sockets.entries())
  socket.addEventListener('message', e => { states[i] = JSON.parse(e.data); });
const command = (i, type) => sockets[i].send(JSON.stringify({ type }));

try {
  await until(() => states.every(state => state?.mqtt_connected));
  command(0, 'start');
  await until(() => states[0]?.running && states[0].total === 0);
  assert.equal(states[1].running, false);
  command(1, 'test');
  const tested = await until(() => states[1]?.junction_test && states[1]?.signs.some(sign => sign.route_counts) && states[1]);
  assert.equal(tested.total, 0);
  assert.equal(states[0].junction_test, false);
  await until(() => states[0]?.gate_flow?.entered >= 11);
  command(0, 'stop');
  await until(() => states[0]?.running === false);
  assert.equal(states[1].junction_test, true);
  command(1, 'stop');
  await until(() => states[1]?.running === false);
  command(1, 'start');
  await until(() => states[1]?.running && states[1].total === 0);
  await until(() => states[1]?.gate_flow?.entered >= 11);
  assert.equal(states[0].running, false);
} finally {
  for (const socket of sockets) {
    if (socket.readyState === WebSocket.OPEN) socket.send('{"type":"stop"}');
    socket.close();
  }
}
console.log(`Matched ${frames.length} Rust/.NET previews plus detector, routes, history, and independent MQTT-backed WebSocket sessions.`);
