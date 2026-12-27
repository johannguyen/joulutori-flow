import type { MapStreamState } from '../../live-map/mapStream';
import { cameraForMap } from './areas';
import { peoplePerMapDot } from './cameraOccupancy';

export function cameraStatus(stream: MapStreamState) {
  if (stream.status === 'connecting') return 'Connecting to the map…';
  if (stream.status === 'reconnecting') return 'Reconnecting to the map…';
  const snapshot = stream.snapshot;
  if (!snapshot) return 'Waiting for map data…';
  if (!snapshot.mqtt_connected) return 'Waiting for the MQTT broker…';
  if (snapshot.junction_test) return 'Testing all signs · cycling through routes and neutral dots';
  if (snapshot.simulator && !snapshot.running) return 'Ready to run the simulator.';
  if (snapshot.total === null) return 'Waiting for a fresh occupancy report from every camera…';
  return snapshot.simulator ? 'Simulator running · 5× playback' : 'Live';
}

export function marketMapModel(stream: MapStreamState, selectedCamera: number | null) {
  const live = stream.status === 'connected' ? stream.snapshot : null;
  const cameras = stream.snapshot?.cameras.map(cameraForMap) ?? [];
  const counts = live?.counts ?? null;
  const queue = live?.opening_queue ?? null;
  const selected = selectedCamera === null ? null : (cameras[selectedCamera] ?? null);
  const peoplePerDot = peoplePerMapDot(counts);

  return { live, cameras, counts, queue, selected, peoplePerDot };
}
