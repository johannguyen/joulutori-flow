export const MAP_WIDTH = 1050;
export const MAP_HEIGHT = 668;

export function mapPoint(x: number, y: number) {
  return { left: `${100 * x / MAP_WIDTH}%`, top: `${100 * y / MAP_HEIGHT}%` };
}
