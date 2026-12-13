import { directionHeadings } from '../../shared/DirectionSign';
import { arrivalSide, groupSigns } from '../../shared/signApproaches';
import type { Camera, JunctionSign, OpeningQueue } from '../../live-map/protocol';
import { junctionCode } from '../../shared/junctionCode';
import { venueMapImage } from '../../shared/venue';
import { areas } from './areas';
import { MapRouteSign, MapRouteTrace } from './MapRouteSign';
import { recommendedWalkingPath, walkingTraceWithApproach } from './walkingPaths';
import { cameraLabel, cameraTotal } from './cameraOccupancy';
import type { AreaCounts } from './cameraOccupancy';
import { AreaCountsLayer, CoverageLayer } from './CoverageLayer';
import { MAP_WIDTH, mapPoint } from './mapCoordinates';
import { visitorClipPath } from './visitorBoundary';

interface CrowdProps {
  counts: AreaCounts | null;
  peoplePerDot: number;
  openingQueue: OpeningQueue | null;
  entranceCounts: readonly number[] | null;
}

function CrowdLayer({ counts, peoplePerDot, openingQueue, entranceCounts }: CrowdProps) {
  return (
    <div className="crowd-layer" style={{ clipPath: visitorClipPath }} aria-hidden="true">
      {counts?.map((count, area) => {
        if (count === null || count === 0) return null;
        const { aisles, queueAisle, entranceAisle } = areas[area];
        const waiting = queueAisle && openingQueue?.area === area ? openingQueue.waiting : 0;
        const dots = Math.ceil((aisles.length ? count : Math.min(count, waiting)) / peoplePerDot);
        const queuedDots = queueAisle && openingQueue?.area === area
          ? Math.min(dots, Math.ceil(waiting / peoplePerDot)) : 0;
        const arriving = entranceAisle ? Math.min(count, entranceCounts?.[area] ?? 0) : 0;
        const arrivalDots = Math.min(dots - queuedDots, Math.round(dots * arriving / count));
        return Array.from({ length: dots }, (_, dot) => {
          if (queueAisle && dot < queuedDots) {
            const [[x1, y1], [x2, y2]] = queueAisle;
            const distance = dot / Math.max(1, queuedDots - 1);
            return <span key={dot} className="person waiting-person"
              style={mapPoint(x1 + (x2 - x1) * distance, y1 + (y2 - y1) * distance)} />;
          }
          const walkingDot = dot - queuedDots;
          if (entranceAisle && walkingDot < arrivalDots) {
            const [[x1, y1], [x2, y2]] = entranceAisle;
            const distance = (walkingDot + 1) / (arrivalDots + 1);
            return <span key={dot} className="person" data-entrance-area={area}
              style={mapPoint(x1 + (x2 - x1) * distance, y1 + (y2 - y1) * distance)} />;
          }
          const aisleDot = walkingDot - arrivalDots;
          const [[x1, y1], [x2, y2]] = aisles[aisleDot % aisles.length];
          const distance = ((Math.floor(aisleDot / aisles.length) * 7) % 17 + 1) / 18;
          const offset = (aisleDot % 3 - 1) * 3;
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
  entranceCounts: readonly number[] | null;
  peoplePerDot: number;
  connected: boolean;
  total: number | null;
  showCoverage: boolean;
  selectedCamera: number | null;
  onCameraSelect: (index: number) => void;
  previewId: string | null;
  onPreview: (sign: JunctionSign, trigger: HTMLButtonElement) => void;
}

export function VenueMap({
  signs, cameras, counts, openingQueue, entranceCounts, peoplePerDot, connected, total, showCoverage, selectedCamera, onCameraSelect, previewId, onPreview,
}: Props) {
  return (
    <figure className="venue" aria-label="Market map with people, cameras, and directions">
      <img src={venueMapImage} width="1800" height="1146" alt="Site map of the 2026 Tampere Christmas Market" />
      <div className="map-cleanup" aria-hidden="true">
        <span className="cover-copy cover-intro" />
        <span className="cover-copy cover-hours" />
        <span className="cover-copy cover-social" />
      </div>
      <CoverageLayer cameras={cameras} counts={counts} total={total} selectedCamera={selectedCamera} visible={showCoverage} />
      <CrowdLayer counts={counts} peoplePerDot={peoplePerDot} openingQueue={openingQueue} entranceCounts={entranceCounts} />
      <AreaCountsLayer cameras={cameras} counts={counts} openingQueue={openingQueue} />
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
          const path = recommendedWalkingPath(sign, recommended);
          const trace = walkingTraceWithApproach(sign, recommended);
          const destination = sign.recommended_branch == null ? null : sign.branch_labels[sign.recommended_branch];
          const state = path && recommended ? destination ?? directionHeadings[recommended] : 'neutral';
          const label = `${code} · ${name} · from ${arrivalSide(sign)} · ${state} · preview monitor`;
          return (
            <div key={id}>
              <span className="junction-approach-line" aria-hidden="true" style={{
                ...mapPoint(ax, ay),
                width: `${100 * Math.hypot(dx, dy) / MAP_WIDTH}%`,
                transform: `rotate(${heading}rad)`,
              }} />
              <button type="button" className="junction-marker" data-junction-marker={id} style={mapPoint(x, y)}
                data-directed={path !== null} aria-haspopup="dialog" aria-expanded={previewId === id}
                aria-controls={previewId === id ? 'monitor-preview' : undefined}
                onClick={event => onPreview(sign, event.currentTarget)}
                aria-label={label} title={label}>
                <MapRouteSign path={path} />
              </button>
              {trace && <MapRouteTrace path={trace} />}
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
