import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
const { outputFiles } = await build({entryPoints:['src/features/market-map/marketMapModel.ts'],bundle:true,format:'esm',write:false});
const { cameraStatus, marketMapModel } = await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));

const snapshot = {
  revision: 1, simulator: true, mqtt_connected: true, running: true,
  counts: [1, null], total: null, opening_queue: {estimated: 4},
  cameras: [{id:'west',name:'West overhead',areas:[0,1],x:198,y:360}],
};

test('disconnected map retains camera locations but never shows old count or queue data', () => {
  const stream={status:'reconnecting',snapshot};
  const map=marketMapModel(stream,0);
  assert.equal(map.live,null);
  assert.equal(map.counts,null);
  assert.equal(map.queue,null);
  assert.equal(map.selected.id,'west');
  assert.match(cameraStatus(stream),/Reconnecting/);
});

test('connected map preserves values including zero and status models simulator versus live', () => {
  const stream={status:'connected',snapshot:{...snapshot,total:0}};
  const map=marketMapModel(stream,2);
  assert.equal(map.live.total,0);
  assert.equal(map.counts,snapshot.counts);
  assert.equal(map.queue,snapshot.opening_queue);
  assert.equal(map.selected,null);
  assert.match(cameraStatus(stream),/Simulator running/);
  assert.equal(cameraStatus({...stream,snapshot:{...stream.snapshot,simulator:false}}),'Live');
  assert.match(cameraStatus({...stream,snapshot:{...stream.snapshot,mqtt_connected:false}}),/MQTT/);
});
