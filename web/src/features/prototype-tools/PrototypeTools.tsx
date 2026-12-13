import { useState } from 'react';
import { HistoricalCounts } from './HistoricalCounts';
import { JunctionDetector } from './JunctionDetector';
import './prototype-tools.css';

export function PrototypeTools() {
  const [showDetector, setShowDetector] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  return (
    <aside className="tools" aria-label="Prototype tools and data">
      <details onToggle={event => { if (event.currentTarget.open) setShowDetector(true); }}>
        <summary>Junction detector and manual controls</summary>
        {showDetector && <JunctionDetector />}
      </details>
      <details onToggle={event => { if (event.currentTarget.open) setShowHistory(true); }}>
        <summary>Historical city counts</summary>
        {showHistory && <HistoricalCounts />}
      </details>
    </aside>
  );
}
