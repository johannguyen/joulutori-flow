import { useEffect, useState } from 'react';
import type { ChangeEvent, MouseEvent } from 'react';
import { venueMapImage } from '../../shared/venue';

type MapSource = 'official' | 'custom';
interface CameraMarker {
  x: number;
  y: number;
  heading: number;
}

export function AdminMap() {
  const [source, setSource] = useState<MapSource>('official');
  const [file, setFile] = useState<File | null>(null);
  const [upload, setUpload] = useState<string | null>(null);
  const [markers, setMarkers] = useState<Partial<Record<MapSource, CameraMarker | null>>>({});
  const [error, setError] = useState('');
  const [headingValue, setHeadingValue] = useState(0);
  const marker = markers[source];
  const image = source === 'official' ? venueMapImage : upload;

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const candidate = new Image();
    candidate.onload = () => {
      setUpload(url);
      setMarkers(current => ({ ...current, custom: null }));
    };
    candidate.onerror = () => setError('Could not open that map image.');
    candidate.src = url;
    return () => {
      candidate.onload = null;
      candidate.onerror = null;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const next = event.currentTarget.files?.[0];
    if (!next) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(next.type)) {
      setError('Choose a PNG, JPEG, or WebP map image.');
      return;
    }
    setError('');
    setUpload(null);
    setFile(next);
  }

  function placeCamera(event: MouseEvent<HTMLImageElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = Math.round((event.clientX - bounds.left) / bounds.width * 100);
    const y = Math.round((event.clientY - bounds.top) / bounds.height * 100);
    setMarkers(current => ({ ...current, [source]: { x, y, heading: headingValue } }));
  }

  return (
    <>
      <h2>Admin control</h2>
      <label>Venue map{' '}
        <select value={source} onChange={event => {
          const next = event.target.value === 'official' ? 'official' : 'custom';
          setSource(next);
          setHeadingValue(markers[next]?.heading ?? 0);
          setError('');
        }}>
          <option value="official">Joulutori 2026 (official)</option>
          <option value="custom">Custom map image</option>
        </select>
      </label>
      {source === 'custom' && <label>Local map image <input type="file" accept="image/png,image/jpeg,image/webp" onChange={chooseFile} /></label>}
      <label>Camera heading (degrees){' '}
        <input type="number" min="0" max="359" value={headingValue} onChange={event => {
          const value = Math.min(359, Math.max(0, Math.round(Number(event.target.value))));
          setHeadingValue(value);
          if (marker) setMarkers(current => ({ ...current, [source]: { ...marker, heading: value } }));
        }} />
      </label>
      {image && (
        <div id="map">
          <img src={image} alt={source === 'official' ? 'Official 2026 Tampere Christmas Market map' : 'Uploaded venue map'} onClick={placeCamera} />
          {marker && <span id="pin" style={{ left: `${marker.x}%`, top: `${marker.y}%` }}>Camera</span>}
        </div>
      )}
      <p role="status">{error || (marker && image
        ? `Camera at ${marker.x}%, ${marker.y}% · heading ${marker.heading}°`
        : image ? 'Click the map to mark the camera.' : 'Choose a custom map image.')}</p>
      {source === 'official' && (
        <small><a href="https://joulutori.tampere.fi/uploads/sites/83/2026/11/b163e4c3-joulutori-kartta-aito-saunan-kohtaamispaikka.pdf#page=1" target="_blank" rel="noreferrer">Official 2026 market map (PDF)</a></small>
      )}
    </>
  );
}
