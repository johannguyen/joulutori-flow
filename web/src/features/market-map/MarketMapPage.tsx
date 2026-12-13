import { useState } from 'react';
import { PrototypeTools } from '../prototype-tools/PrototypeTools';
import type { MapStreamState } from '../../live-map/mapStream';
import type { SimulatorCommand } from '../../live-map/protocol';
import { areas } from './areas';
import { cameraLabel, cameraTotal, peoplePerMapDot } from './cameraOccupancy';
import { VenueMap } from './VenueMap';
import { gateApproaches } from './GateApproachLayer';
import { junctionCode } from '../../shared/junctionCode';
import './market-map.css';

interface Props {
  stream: MapStreamState;
  sendCommand: (command: SimulatorCommand) => void;
}

function cameraStatus(stream: MapStreamState) {
  if (stream.status === 'connecting') return 'Connecting to the map…';
  if (stream.status === 'reconnecting') return 'Reconnecting to the map…';
  const snapshot = stream.snapshot;
  if (!snapshot) return 'Waiting for map data…';
  if (!snapshot.mqtt_connected) return 'Waiting for the MQTT broker…';
  if (snapshot.simulator && !snapshot.running) return 'Ready to simulate camera occupancy over MQTT.';
  if (snapshot.total === null) return 'Waiting for a fresh occupancy report from every camera…';
  return snapshot.simulator ? 'Simulator running · MQTT occupancy reports' : 'Live MQTT occupancy reports';
}

export function MarketMapPage({ stream, sendCommand }: Props) {
  const [showCoverage, setShowCoverage] = useState(true);
  const [selectedGate, setSelectedGate] = useState('');
  const gateApproach = gateApproaches.find(gate => gate.id === selectedGate);
  const [selectedCamera, setSelectedCamera] = useState<number | null>(null);
  const live = stream.status === 'connected' ? stream.snapshot : null;
  const cameras = stream.snapshot?.cameras ?? [];
  const counts = live?.counts ?? null;
  const queue = live?.opening_queue ?? null;
  const queueSign = queue && live?.signs.find(sign => sign.id === queue.junction_id);
  const selected = selectedCamera === null ? null : cameras[selectedCamera];
  const peoplePerDot = peoplePerMapDot(counts);

  return (
    <>
      <main className="dashboard" data-revision={live?.revision}>
        <header className="dashboard-header">
          <div>
            <p className="market-label">Tampere Christmas Market</p>
            <h1>Joulutori Flow</h1>
            {queue && (
              <p className="opening-queue" id="opening-queue">
                <strong>Opening queue</strong> · {queue.waiting} waiting in A{queue.area + 1}
                {queueSign && (
                  <> · <a href={`/junction?id=${encodeURIComponent(queueSign.id)}`} target="_blank" rel="noopener">
                    View {junctionCode(queueSign.display_id)}
                  </a></>
                )}
              </p>
            )}
          </div>
          <div className="occupancy">
            <span>Total people</span>
            <strong id="total-people">{live?.total ?? '—'}</strong>
          </div>
        </header>
        <VenueMap
          signs={stream.snapshot?.signs ?? []}
          cameras={cameras}
          counts={counts}
          openingQueue={queue}
          peoplePerDot={peoplePerDot}
          connected={live !== null}
          showCoverage={showCoverage}
          gateApproach={gateApproach}
          selectedCamera={selectedCamera}
          onCameraSelect={index => setSelectedCamera(current => current === index ? null : index)}
        />
        <div className="sim-controls">
          <div className="sim-actions">
            {stream.snapshot?.simulator !== false && (
              <button id="run-simulator" type="button" disabled={!live || (!live.running && !live.mqtt_connected)}
                onClick={() => sendCommand(live?.running ? 'stop' : 'start')}>
                {live?.running ? 'Stop simulator' : 'Run simulator'}
              </button>
            )}
            <button type="button" aria-controls="coverage" aria-pressed={showCoverage}
              onClick={() => setShowCoverage(visible => !visible)}>
              Camera coverage
            </button>
            <label className="gate-approach-control">
              Walking approach
              <select value={selectedGate} onChange={event => setSelectedGate(event.target.value)}>
                <option value="">Select an entrance</option>
                {gateApproaches.map(gate => <option key={gate.id} value={gate.id}>{gate.name}</option>)}
              </select>
            </label>
            <a href="/junction" target="_blank" rel="noopener">Open junction display</a>
          </div>
          <ul className="map-legend" aria-label="Map legend">
            <li><span className="legend-symbol legend-camera" aria-hidden="true">C</span>Camera location</li>
            <li><span className="legend-line legend-line-boundary" aria-hidden="true" />Modeled visitor boundary</li>
            <li><span className="legend-line legend-line-gate" aria-hidden="true" />Simulation gate</li>
            <li><span className="legend-line" aria-hidden="true" />Camera boundary</li>
            <li><span className="legend-line legend-line-dashed" aria-hidden="true" />Counting area</li>
            <li><span className="legend-symbol legend-sign" aria-hidden="true">▮</span>Select a display to preview its arrows</li>
            <li><span className="legend-person" aria-hidden="true" />About {peoplePerDot} people</li>
          </ul>
          {gateApproach && (
            <p className="gate-approach-summary"><strong>{gateApproach.name}:</strong> {gateApproach.description}</p>
          )}
          <p id="simulation-status" role="status">{cameraStatus(stream)}</p>
          {live?.gate_flow && (
            <p className="gate-flow" id="gate-flow">
              <span>{live.gate_flow.entered} entered</span>
              <span>{live.gate_flow.exited} left</span>
            </p>
          )}
          {cameras.length > 0 && (
            <p className="coverage-summary">{cameras.length} proposed overhead cameras cover {areas.length} modeled areas.</p>
          )}
          {selected && selectedCamera !== null && (
            <div className="camera-detail">
              <strong>{cameraLabel(selected, selectedCamera, cameraTotal(selected, counts))}</strong>
              <ul>
                {selected.areas.map(area => (
                  <li key={area}>{areas[area].name}{counts?.[area] != null && ` · ${counts[area]} people`}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </main>
      <PrototypeTools />
    </>
  );
}
