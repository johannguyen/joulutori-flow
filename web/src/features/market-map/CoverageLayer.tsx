import { memo, useEffect, useRef } from 'react';
import type { Camera, OpeningQueue } from '../../live-map/protocol';
import { areas } from './areas';
import { MAP_HEIGHT, MAP_WIDTH, mapPoint } from './mapCoordinates';
import { crowdShareBand } from './cameraOccupancy';
import type { AreaCounts } from './cameraOccupancy';
import { visitorClipPath, visitorGates, visitorOutline } from './visitorBoundary';

interface CoverageProps {
  cameras: Camera[];
  selectedCamera: number | null;
}

const CoverageBorders = memo(function CoverageBorders({
  cameras, selectedCamera, visible,
}: CoverageProps & { visible: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;

    function polygon(points: readonly number[][]) {
      const path = new Path2D();
      path.moveTo(points[0][0], points[0][1]);
      for (const [x, y] of points.slice(1)) path.lineTo(x, y);
      path.closePath();
      return path;
    }

    const visitorPath = polygon(visitorOutline);
    const paths = areas.map(({ coverage }) => coverage && polygon(coverage));
    const scratch = document.createElement('canvas');
    const outline = scratch.getContext('2d');
    if (!outline) return;

    function redraw() {
      if (!canvas || !context || !outline || canvas.clientWidth === 0) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(canvas.clientWidth * ratio);
      const height = Math.round(canvas.clientHeight * ratio);
      const pixel = MAP_WIDTH / canvas.clientWidth;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      scratch.width = width;
      scratch.height = height;

      context.resetTransform();
      context.clearRect(0, 0, width, height);
      context.scale(width / MAP_WIDTH, height / MAP_HEIGHT);
      context.save();
      if (visible) {
        context.clip(visitorPath);
        context.lineWidth = .9 * pixel;
        context.setLineDash([3 * pixel, 3 * pixel]);
        context.strokeStyle = '#283b45b3';
        for (const path of paths) if (path) context.stroke(path);

        context.resetTransform();
        for (const [index, camera] of cameras.entries()) {
          outline.resetTransform();
          outline.clearRect(0, 0, width, height);
          outline.scale(width / MAP_WIDTH, height / MAP_HEIGHT);
          outline.globalCompositeOperation = 'source-over';
          outline.lineJoin = 'round';
          outline.lineWidth = (index === selectedCamera ? 5 : 3.2) * pixel;
          outline.strokeStyle = '#243e44';
          for (const area of camera.areas) {
            const path = paths[area];
            if (path) outline.stroke(path);
          }

          // Leave only the outer edge so the area dividers stay dashed.
          outline.globalCompositeOperation = 'destination-out';
          for (const area of camera.areas) {
            const path = paths[area];
            if (path) outline.fill(path);
          }

          context.drawImage(scratch, 0, 0);
        }
      }
      context.restore();

      context.lineWidth = 2 * pixel;
      context.setLineDash([]);
      context.lineJoin = 'round';
      context.strokeStyle = '#235146';
      context.stroke(visitorPath);

      context.lineWidth = 3.5 * pixel;
      context.lineCap = 'round';
      for (const { segment: [[x1, y1], [x2, y2]], simulated } of visitorGates) {
        context.strokeStyle = simulated ? '#078654' : '#719487';
        context.setLineDash(simulated ? [] : [2 * pixel, 4 * pixel]);
        context.beginPath();
        context.moveTo(x1, y1);
        context.lineTo(x2, y2);
        context.stroke();
      }
    }

    const observer = new ResizeObserver(redraw);
    observer.observe(canvas);
    redraw();
    return () => observer.disconnect();
  }, [cameras, selectedCamera, visible]);

  return <canvas className="coverage-borders" ref={ref} aria-hidden="true" />;
}, (previous, next) => previous.selectedCamera === next.selectedCamera
  && previous.visible === next.visible
  && previous.cameras.length === next.cameras.length
  && previous.cameras.every((camera, index) => {
    const assigned = next.cameras[index].areas;
    return camera.areas.length === assigned.length && camera.areas.every((area, i) => area === assigned[i]);
  }));

interface CoverageFillProps extends CoverageProps {
  visible: boolean;
  counts: AreaCounts | null;
  total: number | null;
}

export function CoverageLayer({ cameras, selectedCamera, visible, counts, total }: CoverageFillProps) {
  return (
    <div className="coverage" aria-hidden="true">
      <div id="coverage" className="coverage-fill" hidden={!visible} style={{ clipPath: visitorClipPath }}>
        {cameras.map((camera, index) => camera.areas.map(area => {
          const { coverage, name } = areas[area];
          if (!coverage) return null;
          const polygon = coverage.map(([x, y]) => {
            const point = mapPoint(x, y);
            return `${point.left} ${point.top}`;
          }).join(', ');

          return (
            <span key={name}
              className={index === selectedCamera ? 'coverage-area selected' : 'coverage-area'}
              data-camera={index} data-area={area} data-crowd-share={crowdShareBand(counts?.[area], total)}
              style={{ clipPath: `polygon(${polygon})` }} />
          );
        }))}
      </div>
      <CoverageBorders cameras={cameras} selectedCamera={selectedCamera} visible={visible} />
    </div>
  );
}

interface AreaCountsProps {
  cameras: Camera[];
  counts: AreaCounts | null;
  openingQueue: OpeningQueue | null;
}

export function AreaCountsLayer({ cameras, counts, openingQueue }: AreaCountsProps) {
  return (
    <div className="area-counts" role="group" aria-label="People by counting area">
      {cameras.map((camera, index) => camera.areas.map(area => {
        const { name, labelPosition } = areas[area];
        const count = counts?.[area] ?? null;
        const waiting = openingQueue?.area === area ? openingQueue.waiting : 0;
        const occupancy = count === null ? 'count unavailable' : `${count} people`;
        const label = `Area ${area + 1}, ${name}, ${occupancy}${waiting ? `, ${waiting} waiting` : ''}`;

        return (
          <span key={area} className="area-count" role="img" data-area={area} data-camera={index}
            data-queued={waiting > 0} style={mapPoint(...labelPosition)} aria-label={label} title={label}>
            <span>A{area + 1}</span><strong>{count ?? '—'}</strong>
          </span>
        );
      }))}
    </div>
  );
}
