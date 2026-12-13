import type { Camera, JunctionSign, OpeningQueue } from '../../live-map/protocol';
import { DirectionSign } from '../../shared/DirectionSign';
import { junctionCode } from '../../shared/junctionCode';
import { venueMapImage } from '../../shared/venue';
import { areas } from './areas';
import { cameraLabel, cameraTotal } from './cameraOccupancy';
import type { AreaCounts } from './cameraOccupancy';
import { AreaCountsLayer, CoverageLayer } from './CoverageLayer';
import { MAP_WIDTH, mapPoint } from './mapCoordinates';
import { visitorClipPath } from './visitorBoundary';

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
  selectedCamera: number | null;
  onCameraSelect: (index: number) => void;
}

export function VenueMap({
  signs, cameras, counts, openingQueue, peoplePerDot, connected, showCoverage, selectedCamera, onCameraSelect,
}: Props) {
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
      <div className="equipment">
        {signs.map(({ id, display_id, name, x, y, branches, branch_labels, direction, decision_point }) => {
          const code = junctionCode(display_id);
          const dx = decision_point ? decision_point[0] - x : 0;
          const dy = decision_point ? decision_point[1] - y : 0;
          return (
            <div key={id}>
              {decision_point && (
                <>
                  <span className="junction-approach-line" aria-hidden="true" style={{
                    ...mapPoint(x, y),
                    width: `${100 * Math.hypot(dx, dy) / MAP_WIDTH}%`,
                    transform: `rotate(${Math.atan2(dy, dx)}rad)`,
                  }} />
                  <span className="junction-decision-point" style={mapPoint(...decision_point)}
                    role="img" aria-label={`${code} junction`} title={`${code} junction`} />
                </>
              )}
              <div className="junction-marker" data-junction-marker={id} style={mapPoint(x, y)}>
                <DirectionSign className="junction-sign" junctionId={id}
                  name={`${code} · ${name}${decision_point ? ' approach sign' : ''}`}
                  branches={branches} labels={branch_labels}
                  direction={connected ? direction : null} />
                <span className="junction-id" aria-hidden="true">{code}</span>
              </div>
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
    </figure>
  );
}
