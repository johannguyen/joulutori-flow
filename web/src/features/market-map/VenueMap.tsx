import { useState } from 'react';
import { DirectionSign, directionHeadings } from '../../shared/DirectionSign';
import { arrivalSide, groupSigns } from '../../shared/signApproaches';
import type { Camera, JunctionSign, OpeningQueue } from '../../live-map/protocol';
import { junctionCode } from '../../shared/junctionCode';
import { venueMapImage } from '../../shared/venue';
import { areas } from './areas';
import { cameraLabel, cameraTotal } from './cameraOccupancy';
import type { AreaCounts } from './cameraOccupancy';
import { AreaCountsLayer, CoverageLayer } from './CoverageLayer';
import { MAP_WIDTH, mapPoint } from './mapCoordinates';
import { visitorClipPath } from './visitorBoundary';
import { GateApproachLayer } from './GateApproachLayer';
import type { GateApproach } from './GateApproachLayer';

interface CrowdProps {
  counts: AreaCounts | null;
  peoplePerDot: number;
  openingQueue: OpeningQueue | null;
}

function CrowdLayer({ counts, peoplePerDot, openingQueue }: CrowdProps) {
  return (
    <div className="crowd-layer" style={{ clipPath: visitorClipPath }} aria-hidden="true">
      {counts?.map((count, area) => {
        if (count === null || count === 0) return null;
        const { aisles, queueAisle } = areas[area];
        const dots = Math.ceil(count / peoplePerDot);
        const queuedDots = queueAisle && openingQueue?.area === area
          ? Math.min(dots, Math.ceil(openingQueue.waiting / peoplePerDot)) : 0;
        return Array.from({ length: dots }, (_, dot) => {
          if (queueAisle && dot < queuedDots) {
            const [[x1, y1], [x2, y2]] = queueAisle;
            const distance = dot / Math.max(1, queuedDots - 1);
            return <span key={dot} className="person waiting-person"
              style={mapPoint(x1 + (x2 - x1) * distance, y1 + (y2 - y1) * distance)} />;
          }
          const [[x1, y1], [x2, y2]] = aisles[dot % aisles.length];
          const distance = ((Math.floor(dot / aisles.length) * 7) % 17 + 1) / 18;
          const offset = (dot % 3 - 1) * 3;
          const x = x1 + (x2 - x1) * distance + offset;
          const y = y1 + (y2 - y1) * distance - offset;
          return <span key={dot} className="person" style={mapPoint(x, y)} />;
        });
      })}
    </div>
  );
}

interface Props {
  signs: JunctionSign[];
  cameras: Camera[];
  counts: AreaCounts | null;
  openingQueue: OpeningQueue | null;
  peoplePerDot: number;
  connected: boolean;
  showCoverage: boolean;
  gateApproach?: GateApproach;
  selectedCamera: number | null;
  onCameraSelect: (index: number) => void;
}

export function VenueMap({
  signs, cameras, counts, openingQueue, peoplePerDot, connected, showCoverage, gateApproach, selectedCamera, onCameraSelect,
}: Props) {
  const [selectedSignId, setSelectedSignId] = useState<string | null>(null);
  const selectedSign = signs.find(sign => sign.id === selectedSignId);
  return (
    <figure className="venue" aria-label="Market map with people, cameras, and directions">
      <img src={venueMapImage} width="1800" height="1146" alt="Site map of the 2026 Tampere Christmas Market" />
      <div className="map-cleanup" aria-hidden="true">
        <span className="cover-copy cover-intro" />
        <span className="cover-copy cover-hours" />
        <span className="cover-copy cover-social" />
      </div>
      <CoverageLayer cameras={cameras} selectedCamera={selectedCamera} visible={showCoverage} />
      <CrowdLayer counts={counts} peoplePerDot={peoplePerDot} openingQueue={openingQueue} />
      <AreaCountsLayer cameras={cameras} counts={counts} openingQueue={openingQueue} />
      {gateApproach && <GateApproachLayer approach={gateApproach} />}
      <div className="equipment">
        {groupSigns(signs).map(([first]) => (
          <span key={first.display_id} className="junction-decision-point" style={mapPoint(...first.decision_point)}
            role="img" aria-label={`${junctionCode(first.display_id)} junction`} title={`${junctionCode(first.display_id)} junction`} />
        ))}
        {signs.map(sign => {
          const { id, display_id, name, x, y, direction, decision_point, arrival_point } = sign;
          const code = junctionCode(display_id);
          const [ax, ay] = arrival_point;
          const dx = decision_point[0] - ax;
          const dy = decision_point[1] - ay;
          const heading = Math.atan2(dy, dx);
          const recommended = connected ? direction : null;
          const state = recommended ? directionHeadings[recommended] : 'neutral';
          const label = `${code} · ${name} · from ${arrivalSide(sign)} · ${state} · preview sign`;
          return (
            <div key={id}>
              <span className="junction-approach-line" aria-hidden="true" style={{
                ...mapPoint(ax, ay),
                width: `${100 * Math.hypot(dx, dy) / MAP_WIDTH}%`,
                transform: `rotate(${heading}rad)`,
              }} />
              <button type="button" className="junction-marker" data-junction-marker={id} style={mapPoint(x, y)}
                data-directed={recommended !== null} data-gate-face={gateApproach?.faceId === id}
                aria-label={label} title={label} aria-pressed={selectedSign?.id === id}
                onClick={() => setSelectedSignId(selectedSign?.id === id ? null : id)}>
                <span aria-hidden="true" className={recommended ? 'junction-marker-arrow' : 'junction-marker-dot'}>
                  {recommended}
                </span>
              </button>
            </div>
          );
        })}
      </div>
      <div className="equipment">
        {cameras.map((camera, index) => {
          const label = cameraLabel(camera, index, cameraTotal(camera, counts));
          return (
            <div key={camera.id} className="camera-location" style={mapPoint(camera.x, camera.y)} data-camera={index}>
              <button type="button" className="camera-marker" data-camera-id={camera.id}
                title={label} aria-label={label} aria-pressed={selectedCamera === index}
                onClick={() => onCameraSelect(index)}>
                <span className="camera-pin" aria-hidden="true" />
                C{index + 1}<b>{camera.areas.length} areas</b>
              </button>
            </div>
          );
        })}
      </div>
      {selectedSign && (
        <aside className="map-sign-preview" role="region" aria-label="Visitor-facing sign preview">
          <div className="map-sign-heading">
            <strong>{junctionCode(selectedSign.display_id)} · from {arrivalSide(selectedSign)}</strong>
            <button type="button" aria-label="Close sign preview" onClick={() => setSelectedSignId(null)}>×</button>
          </div>
          <DirectionSign className="display-arrow map-sign-board" junctionId={selectedSign.id}
            name={selectedSign.name} branches={selectedSign.branches} labels={selectedSign.branch_labels}
            direction={connected ? selectedSign.direction : null} />
          <a href={`/junction?id=${encodeURIComponent(selectedSign.id)}`}>Open full-screen sign</a>
        </aside>
      )}
    </figure>
  );
}
