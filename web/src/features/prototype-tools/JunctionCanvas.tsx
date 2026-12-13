import { useEffect, useRef } from 'react';
import type { Detection } from './api';

export function JunctionCanvas({ result }: { result: Detection | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 360, 360);
    if (!result) return;

    const rows = result.mask.trim().split(/\r?\n/);
    const sx = 360 / rows[0].length;
    const sy = 360 / rows.length;
    rows.forEach((row, y) => [...row].forEach((cell, x) => {
      ctx.fillStyle = cell === '.' ? '#f0f3db' : '#10241f';
      ctx.fillRect(x * sx, y * sy, sx + 0.3, sy + 0.3);
    }));
    if (result.type === 'unknown') return;

    const [cx, cy] = result.center;
    ctx.strokeStyle = '#e14324';
    ctx.lineWidth = 4;
    for (const [x, y] of result.exits) {
      ctx.beginPath();
      ctx.moveTo((cx + 0.5) * sx, (cy + 0.5) * sy);
      ctx.lineTo((x + 0.5) * sx, (y + 0.5) * sy);
      ctx.stroke();
    }
  }, [result]);
  return <canvas ref={canvas} width={360} height={360} aria-label="Synthetic junction mask and detected branches" />;
}
