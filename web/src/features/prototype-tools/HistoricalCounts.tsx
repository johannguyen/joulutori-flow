import { useEffect, useState } from 'react';
import { getHistoricalCounts } from './api';
import type { HistoricalCount } from './api';

export function HistoricalCounts() {
  const [rows, setRows] = useState<HistoricalCount[] | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getHistoricalCounts(controller.signal).then(rows => {
      if (!controller.signal.aborted) setRows(rows);
    }).catch(() => {
      if (!controller.signal.aborted) setUnavailable(true);
    });
    return () => controller.abort();
  }, []);

  return (
    <>
      <p>Tampere WFS historical pedestrian counts from streets near the market.</p>
      {rows
        ? <ul>{rows.slice(0, 8).map((row, i) => <li key={i}>{row.site} · {row.date} · {row.afternoon_pedestrians ?? '—'} pedestrians in afternoon peak hour</li>)}</ul>
        : <p>{unavailable ? 'Sample unavailable' : 'Loading counts…'}</p>}
    </>
  );
}
