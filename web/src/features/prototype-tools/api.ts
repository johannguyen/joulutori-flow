import { backendPath } from '../../shared/backendChoice';
import { isNonNegativeInteger, isObject } from '../../shared/json';

export type Fixture = 'tee' | 'cross' | 'straight';
type Point = [number, number];
type Junction =
  | { type: 'unknown' }
  | { type: 'T' | 'three-way' | 'four-way'; center: Point; exits: Point[] };

export type Detection = Junction & { mask: string };
export interface HistoricalCount {
  site: string;
  date: string;
  afternoon_pedestrians: number | null;
}

function isPoint(value: unknown): value is Point {
  return Array.isArray(value) && value.length === 2 && value.every(isNonNegativeInteger);
}

function isJunction(value: unknown): value is Junction {
  if (!isObject(value)) return false;
  if (value.type === 'unknown') return true;
  return (value.type === 'T' || value.type === 'three-way' || value.type === 'four-way')
    && isPoint(value.center)
    && Array.isArray(value.exits) && value.exits.every(isPoint);
}

function isHistoricalCount(value: unknown): value is HistoricalCount {
  return isObject(value)
    && typeof value.site === 'string' && typeof value.date === 'string'
    && (value.afternoon_pedestrians === null || isNonNegativeInteger(value.afternoon_pedestrians));
}

async function request(path: string, options: RequestInit) {
  const response = await fetch(backendPath(path), options);
  if (!response.ok) throw new Error(await response.text() || `Request failed (${response.status})`);
  return response;
}

export async function detectJunction(fixture: Fixture | null, mask: string, signal: AbortSignal): Promise<Detection> {
  const input = fixture ? await (await request(`/api/demo/${fixture}`, { signal })).text() : mask;
  const response = await request('/api/detect', { method: 'POST', body: input, signal });
  const result: unknown = await response.json();
  if (!isJunction(result)) throw new Error('Invalid junction response.');
  return { ...result, mask: input };
}

export async function recommendAisle(counts: number[], approved: boolean[], signal: AbortSignal) {
  const body = `${counts.join(',')}\n${approved.map(Number).join(',')}\nfresh`;
  const response = await request('/api/route', { method: 'POST', body, signal });
  const result: unknown = await response.json();
  if (!isObject(result) || (result.route !== null && !isNonNegativeInteger(result.route))) {
    throw new Error('Invalid aisle recommendation.');
  }
  return result.route;
}

export async function getHistoricalCounts(signal: AbortSignal) {
  const response = await request('/api/counts', { signal });
  const result: unknown = await response.json();
  if (!Array.isArray(result) || !result.every(isHistoricalCount)) throw new Error('Invalid historical counts.');
  return result;
}
