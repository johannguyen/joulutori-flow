import { useEffect, useState } from 'react';
import { recommendAisle } from './api';

export interface ManualRoute {
  direction: string;
  count: string;
  approved: boolean;
}

interface Props {
  routes: ManualRoute[];
  onRouteChange: (index: number, change: Partial<ManualRoute>) => void;
}

export function ManualSign({ routes, onRouteChange }: Props) {
  const [fresh, setFresh] = useState(true);
  const [result, setResult] = useState<{ routes: ManualRoute[]; direction: string | null } | null>(null);
  const direction = fresh && result?.routes === routes ? result.direction : null;

  useEffect(() => {
    if (!routes.length || !fresh) return;
    const controller = new AbortController();
    const counts = routes.map(row => Number(row.count) || 0);
    const approved = routes.map(row => row.approved);
    recommendAisle(counts, approved, controller.signal).then(route => {
      if (!controller.signal.aborted) {
        setResult({ routes, direction: route === null ? null : routes[route]?.direction ?? null });
      }
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ routes, direction: null });
    });
    return () => controller.abort();
  }, [routes, fresh]);

  return (
    <>
      <h2>Visitor sign</h2>
      <div id="sign" aria-live="polite">
        {direction ? <span><strong>{direction}</strong>Quieter route</span> : 'Follow venue signs'}
      </div>
      <p><small>Approve two routes to the same destination before comparing their simulated counts.</small></p>
      {routes.map(({ direction, count, approved }, i) => (
        <label key={i}>
          {direction} Route {i + 1}{' '}
          <input type="checkbox" checked={approved} aria-label={`Approve route ${i + 1}`}
            onChange={event => onRouteChange(i, { approved: event.target.checked })} />
          Approved · <input type="number" min="0" value={count} aria-label={`Simulated count for route ${i + 1}`}
            onChange={event => onRouteChange(i, { count: event.target.value })} />
        </label>
      ))}
      <label>
        <input type="checkbox" checked={fresh} onChange={event => {
          setResult(null);
          setFresh(event.target.checked);
        }} />
        Simulated readings are fresh
      </label>
    </>
  );
}
