import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { KeyboardEvent as KeyEvent, PointerEvent as Pointer } from 'react';
import type { JunctionSign } from '../../live-map/protocol';
import { DirectionSign } from '../../shared/DirectionSign';
import { junctionCode } from '../../shared/junctionCode';
import { adjustPreview, fitPreview, initialPreview } from './previewGeometry';
import type { PreviewAction, PreviewBounds } from './previewGeometry';
import './monitor-preview.css';

export type PreviewSelection = Pick<JunctionSign, 'id' | 'display_id' | 'name'>;

interface Props {
  selection: PreviewSelection;
  sign?: JunctionSign;
  onClose: () => void;
}

const viewport = () => ({ width: window.innerWidth, height: window.innerHeight });
const keyDelta: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
};

export function MonitorPreview({ selection, sign, onClose }: Props) {
  const [bounds, setBounds] = useState(() => initialPreview(viewport()));
  const drag = useRef<{ pointerId: number; x: number; y: number; start: PreviewBounds } | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeButton.current?.focus({ preventScroll: true });
    const fit = () => {
      drag.current = null;
      setBounds(current => fitPreview(current, viewport()));
    };
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [onClose]);

  function handle(action: PreviewAction) {
    return {
      onPointerDown(event: Pointer<HTMLButtonElement>) {
        if (event.button !== 0 || !event.isPrimary) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, start: bounds };
      },
      onPointerMove(event: Pointer<HTMLButtonElement>) {
        const tracking = drag.current;
        if (!tracking || tracking.pointerId !== event.pointerId) return;
        setBounds(adjustPreview(tracking.start, action, event.clientX - tracking.x, event.clientY - tracking.y, viewport()));
      },
      onLostPointerCapture() { drag.current = null; },
      onKeyDown(event: KeyEvent<HTMLButtonElement>) {
        const delta = keyDelta[event.key];
        if (!delta) return;
        event.preventDefault();
        const step = event.shiftKey ? 40 : 10;
        setBounds(current => adjustPreview(current, action, delta[0] * step, delta[1] * step, viewport()));
      },
    };
  }

  return createPortal(
    <section className="monitor-preview" role="dialog" id="monitor-preview"
      aria-label={`${junctionCode(selection.display_id)} · ${selection.name} monitor preview`}
      style={{ left: bounds.x, top: bounds.y, width: bounds.width, height: bounds.height }}>
      <header className="monitor-preview-bar">
        <h2>
          <button type="button" className="monitor-preview-move"
            aria-label={`Move ${junctionCode(selection.display_id)} monitor preview; use arrow keys`}
            title="Drag to move" {...handle('move')}>
            <strong>{junctionCode(selection.display_id)}</strong>
            <span>{selection.name}</span>
          </button>
        </h2>
        <button ref={closeButton} type="button" className="monitor-preview-close" aria-label="Close monitor preview" onClick={onClose}>×</button>
      </header>
      <div className="monitor-preview-screen">
        <DirectionSign sign={sign} direction={sign?.direction ?? null} />
      </div>
      <footer className="monitor-preview-footer">
        <a href={`/junction?id=${encodeURIComponent(selection.id)}`}>Open full monitor</a>
        <button type="button" className="monitor-preview-resize"
          aria-label="Resize monitor preview; use arrow keys" title="Drag to resize" {...handle('resize')}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            <path d="M3 13 13 3M8 13l5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </footer>
    </section>,
    document.body,
  );
}
