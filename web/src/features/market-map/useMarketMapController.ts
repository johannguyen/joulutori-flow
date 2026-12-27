import { useCallback, useRef, useState } from 'react';
import type { PreviewSelection } from '../monitor-preview/MonitorPreview';

export function useMarketMapController() {
  const [showCoverage, setShowCoverage] = useState(true);
  const [selectedCamera, setSelectedCamera] = useState<number | null>(null);
  const [preview, setPreview] = useState<PreviewSelection | null>(null);
  const previewTrigger = useRef<HTMLButtonElement | null>(null);
  const closePreview = useCallback(() => {
    setPreview(null);
    previewTrigger.current?.focus({ preventScroll: true });
    previewTrigger.current = null;
  }, []);
  const toggleCoverage = () => setShowCoverage(visible => !visible);
  const selectCamera = (index: number) => setSelectedCamera(current => current === index ? null : index);
  const openPreview = (sign: PreviewSelection, trigger: HTMLButtonElement) => {
    previewTrigger.current = trigger;
    setPreview({ id: sign.id, display_id: sign.display_id, name: sign.name });
  };
  return { showCoverage, toggleCoverage, selectedCamera, selectCamera, preview, openPreview, closePreview };
}
