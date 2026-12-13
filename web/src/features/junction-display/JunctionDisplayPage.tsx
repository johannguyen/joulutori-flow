import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { MapStreamState } from '../../live-map/mapStream';
import { DirectionSign } from '../../shared/DirectionSign';
import { junctionCode } from '../../shared/junctionCode';
import './junction-display.css';

export function JunctionDisplayPage({ stream }: { stream: MapStreamState }) {
  const [confirmed, setConfirmed] = useState(() => new URLSearchParams(location.search).get('id') ?? '');
  const [selection, setSelection] = useState(confirmed);

  useEffect(() => {
    document.title = 'Junction display · Joulutori Flow';

    function exitDisplay(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setConfirmed('');
        history.replaceState(null, '', location.pathname);
      }
    }

    window.addEventListener('keydown', exitDisplay);
    return () => window.removeEventListener('keydown', exitDisplay);
  }, []);

  const connected = stream.status === 'connected';
  const signs = stream.snapshot?.signs ?? [];
  const sign = signs.find(sign => sign.id === confirmed);
  const validSelection = signs.some(sign => sign.id === selection);
  const canConfirm = connected && validSelection;

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canConfirm) return;
    setConfirmed(selection);
    history.replaceState(null, '', `?id=${encodeURIComponent(selection)}`);
  }

  if (sign || (confirmed && !stream.snapshot)) {
    return (
      <main className="junction-display" data-revision={connected ? stream.snapshot.revision : undefined}>
        <p className="display-location">{sign ? `${junctionCode(sign.display_id)} · ${sign.name}` : 'Waiting for junction data'}</p>
        <DirectionSign className="display-arrow" junctionId={confirmed} name={sign?.name}
          branches={sign?.branches ?? []} labels={sign?.branch_labels ?? []}
          direction={connected ? sign?.direction ?? null : null} />
      </main>
    );
  }

  return (
    <main className="display-setup">
      <p className="market-label">Joulutori Flow</p>
      <h1>Junction display</h1>
      <form onSubmit={confirm}>
        <label htmlFor="junction-select">Junction</label>
        <select id="junction-select" value={validSelection ? selection : ''} disabled={!connected}
          onChange={event => setSelection(event.target.value)} required>
          <option value="">Select a junction</option>
          {signs.map(({ id, display_id, name }) => (
            <option key={id} value={id}>{junctionCode(display_id)} · {name}</option>
          ))}
        </select>
        <button type="submit" disabled={!canConfirm}>Confirm junction</button>
      </form>
      <p role="status">{connected ? 'Press Esc on the display to choose another junction.' : 'Connecting to the map…'}</p>
    </main>
  );
}
