import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminMap } from './AdminMap';
import { detectJunction } from './api';
import type { Detection, Fixture } from './api';
import { JunctionCanvas } from './JunctionCanvas';
import { ManualSign } from './ManualSign';
import type { ManualRoute } from './ManualSign';

const fixtures: [Fixture, string][] = [
  ['tee', 'T fixture'],
  ['cross', 'Four-way fixture'],
  ['straight', 'Straight fixture'],
];

function heading(x: number, y: number, [cx, cy]: [number, number]) {
  const index = Math.round(Math.atan2(y - cy, x - cx) * 4 / Math.PI);
  return ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'][(index + 8) % 8];
}

export function JunctionDetector() {
  const [mask, setMask] = useState('');
  const [result, setResult] = useState<Detection | null>(null);
  const [error, setError] = useState('');
  const [routes, setRoutes] = useState<ManualRoute[]>([]);
  const activeRequest = useRef<AbortController | null>(null);

  const detect = useCallback(async (fixture: Fixture | null, mask = '') => {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setError('');
    try {
      const match = await detectJunction(fixture, mask, controller.signal);
      if (controller.signal.aborted) return;
      setMask(match.mask);
      setResult(match);
      setRoutes(match.type === 'unknown' ? [] : match.exits.map(([x, y], i) => ({
        direction: heading(x, y, match.center),
        count: String(4 + i * 6),
        approved: false,
      })));
    } catch (error) {
      if (controller.signal.aborted) return;
      setError(error instanceof Error ? error.message : 'Detection unavailable');
      setResult(null);
      setRoutes([]);
    }
  }, []);

  useEffect(() => {
    void detect('tee');
    return () => activeRequest.current?.abort();
  }, [detect]);

  const status = result?.type === 'unknown' ? 'Unknown: no supported junction detected.' : result && `Detected: ${result.type}`;

  return (
    <div className="tools-grid">
      <section>
        <h2>Junction detector</h2>
        <p>White cells are walkable. Dark cells are obstacles.</p>
        {fixtures.map(([id, label]) => <button key={id} type="button" onClick={() => void detect(id)}>{label}</button>)}
        <JunctionCanvas result={result} />
        <p role="status">{error || status}</p>
        <details>
          <summary>Test another ASCII walkability mask</summary>
          <label>Mask: . walkable, # blocked<textarea rows={6} value={mask} onChange={event => setMask(event.target.value)} /></label>
          <button type="button" onClick={() => void detect(null, mask)}>Detect</button>
        </details>
      </section>
      <section>
        <ManualSign routes={routes} onRouteChange={(index, change) => {
          setRoutes(current => current.map((route, i) => i === index ? { ...route, ...change } : route));
        }} />
        <AdminMap />
      </section>
    </div>
  );
}
