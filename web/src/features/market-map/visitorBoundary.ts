import boundary from '../../../assets/visitor-boundary.json';
import { mapPoint } from './mapCoordinates';

export const visitorOutline = boundary.outline;
export const visitorGates = boundary.gates;

export const visitorClipPath = `polygon(${visitorOutline.map(([x, y]) => {
  const point = mapPoint(x, y);
  return `${point.left} ${point.top}`;
}).join(', ')})`;
