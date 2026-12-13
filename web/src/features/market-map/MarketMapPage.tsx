import { useCallback, useRef, useState } from 'react';
import { PrototypeTools } from '../prototype-tools/PrototypeTools';
import type { MapStreamState } from '../../live-map/mapStream';
import type { SimulatorCommand } from '../../live-map/protocol';
import { areas, cameraForMap } from './areas';
import { cameraLabel, cameraTotal, crowdShareLegend, peoplePerMapDot } from './cameraOccupancy';
import { VenueMap } from './VenueMap';
import { MonitorPreview } from '../monitor-preview/MonitorPreview';
import type { PreviewSelection } from '../monitor-preview/MonitorPreview';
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
  if (snapshot.junction_test) return 'Testing all signs · cycling through routes and neutral dots';
  if (snapshot.simulator && !snapshot.running) return 'Ready to run the simulator.';
  if (snapshot.total === null) return 'Waiting for a fresh occupancy report from every camera…';
  return snapshot.simulator ? 'Simulator running · 5× playback' : 'Live';
}

export function MarketMapPage({ stream, sendCommand }: Props) {
  const [showCoverage, setShowCoverage] = useState(true);
  const [selectedCamera, setSelectedCamera] = useState<number | null>(null);
  const [preview, setPreview] = useState<PreviewSelection | null>(null);
  const previewTrigger = useRef<HTMLButtonElement | null>(null);
  const closePreview = useCallback(() => {
    setPreview(null);
    previewTrigger.current?.focus({ preventScroll: true });
    previewTrigger.current = null;
  }, []);
  const live = stream.status === 'connected' ? stream.snapshot : null;
  const cameras = stream.snapshot?.cameras.map(cameraForMap) ?? [];
  const counts = live?.counts ?? null;
  const queue = live?.opening_queue ?? null;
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
                <strong>Café queue</strong> · {queue.waiting} waiting near the café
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
          entranceCounts={live?.entrance_counts ?? null}
          peoplePerDot={peoplePerDot}
          connected={live !== null}
          total={live?.total ?? null}
          showCoverage={showCoverage}
          selectedCamera={selectedCamera}
          onCameraSelect={index => setSelectedCamera(current => current === index ? null : index)}
          previewId={preview?.id ?? null}
          onPreview={(sign, trigger) => {
            previewTrigger.current = trigger;
            setPreview({ id: sign.id, display_id: sign.display_id, name: sign.name });
          }}
        />
        <div className="sim-controls">
          <div className="sim-actions">
            {stream.snapshot?.simulator !== false && (
              <button id="run-simulator" type="button" disabled={!live || (!live.running && !live.mqtt_connected)}
                onClick={() => sendCommand(live?.running ? 'stop' : 'start')}>
                {live?.running ? (live.junction_test ? 'Stop sign test' : 'Stop simulator') : 'Run simulator'}
              </button>
            )}
            {stream.snapshot?.simulator !== false && !live?.running && (
              <button type="button" disabled={!live?.mqtt_connected} onClick={() => sendCommand('test')}>
                Test all signs
              </button>
            )}
            <button type="button" aria-controls="coverage" aria-pressed={showCoverage}
              onClick={() => setShowCoverage(visible => !visible)}>
              Camera coverage
            </button>
            <a href="/junction" target="_blank" rel="noopener">Open junction display</a>
          </div>
          <ul className="map-legend" aria-label="Map legend">
            <li><span className="legend-symbol legend-camera" aria-hidden="true">C</span>Camera location</li>
            <li><span className="legend-line legend-line-boundary" aria-hidden="true" />Modeled visitor boundary</li>
            <li><span className="legend-line legend-line-gate" aria-hidden="true" />Simulation gate</li>
            <li><span className="legend-line" aria-hidden="true" />Camera boundary</li>
            <li><span className="legend-line legend-line-dashed" aria-hidden="true" />Counting area</li>
            <li><span className="legend-person" aria-hidden="true" />About {peoplePerDot} people</li>
          </ul>
          {showCoverage && (
            <ul className="map-legend crowd-share-legend" aria-label="Area color by share of the market total">
              <li>Share of visitors:</li>
              {crowdShareLegend.map(({ band, label }) => (
                <li key={band}><span className="crowd-share-swatch" data-crowd-share={band} aria-hidden="true" />{label}</li>
              ))}
            </ul>
          )}
          <p id="simulation-status" role="status">{cameraStatus(stream)}</p>
          {live?.gate_flow && (
            <p className="gate-flow" id="gate-flow">
              <span>{live.gate_flow.entered} entered</span>
              <span>{live.gate_flow.exited} left</span>
            </p>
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
      {preview && <MonitorPreview selection={preview}
        sign={live?.signs.find(sign => sign.id === preview.id)} onClose={closePreview} />}
    </>
  );
}
