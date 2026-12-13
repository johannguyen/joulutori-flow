export interface PreviewBounds { x: number; y: number; width: number; height: number }
export interface Viewport { width: number; height: number }
export type PreviewAction = 'move' | 'resize';

const inset = 8;
const clamp = (value: number, lower: number, upper: number) => Math.min(upper, Math.max(lower, value));

export function fitPreview(bounds: PreviewBounds, viewport: Viewport): PreviewBounds {
  const availableWidth = Math.max(1, viewport.width - 2 * inset);
  const availableHeight = Math.max(1, viewport.height - 2 * inset);
  const width = clamp(bounds.width, Math.min(248, availableWidth), availableWidth);
  const height = clamp(bounds.height, Math.min(190, availableHeight), availableHeight);
  return {
    x: clamp(bounds.x, inset, inset + availableWidth - width),
    y: clamp(bounds.y, inset, inset + availableHeight - height),
    width, height,
  };
}

export function initialPreview(viewport: Viewport): PreviewBounds {
  return fitPreview({ x: viewport.width - 416, y: 82, width: 400, height: 312 }, viewport);
}

export function adjustPreview(bounds: PreviewBounds, action: PreviewAction, dx: number, dy: number, viewport: Viewport): PreviewBounds {
  const safe = fitPreview(bounds, viewport);
  if (action === 'move') {
    return fitPreview({ ...safe, x: safe.x + dx, y: safe.y + dy }, viewport);
  }
  // Resizing from the lower-right corner never moves the top-left corner.
  const right = viewport.width - inset;
  const bottom = viewport.height - inset;
  return fitPreview({
    ...safe,
    width: Math.min(safe.width + dx, right - safe.x),
    height: Math.min(safe.height + dy, bottom - safe.y),
  }, viewport);
}
