import { JunctionDisplayPage } from './features/junction-display/JunctionDisplayPage';
import { MarketMapPage } from './features/market-map/MarketMapPage';
import { useMapStream } from './live-map/useMapStream';

export function App() {
  const { state, sendCommand } = useMapStream();

  if (/^\/junction\/?$/.test(window.location.pathname)) {
    return <JunctionDisplayPage stream={state} />;
  }

  return <MarketMapPage stream={state} sendCommand={sendCommand} />;
}
