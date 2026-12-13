import { isNonNegativeInteger, isObject } from '../shared/json.ts';

const AREA_COUNT = 8;
const MAX_MESSAGE_LENGTH = 16_384;
const MAX_ENTRIES = 64;

interface MapMarker {
  id: string;
  name: string;
  x: number;
  y: number;
}

export interface Camera extends MapMarker {
  areas: number[];
}

export type Direction = '←' | '→' | '↑' | '↓' | '↖' | '↗' | '↙' | '↘';

export interface JunctionSign extends MapMarker {
  display_id: number;
  branches: Direction[];
  branch_labels: (string | null)[];
  direction: Direction | null;
  recommended_branch?: number;
  route_counts?: number[];
  decision_point: [number, number];
  arrival_point: [number, number];
}

export interface OpeningQueue {
  area: number;
  waiting: number;
}

export interface MapSnapshot {
  revision: number;
  simulator: boolean;
  junction_test?: boolean;
  running: boolean;
  mqtt_connected: boolean;
  cameras: Camera[];
  counts: (number | null)[];
  total: number | null;
  gate_flow: { entered: number; exited: number } | null;
  opening_queue: OpeningQueue | null;
  entrance_counts?: number[] | null;
  signs: JunctionSign[];
}

export type SimulatorCommand = 'start' | 'test' | 'stop';

function isMapMarker(value: Record<string, unknown>): value is Record<string, unknown> & MapMarker {
  return typeof value.id === 'string' && value.id.length > 0
    && typeof value.name === 'string' && value.name.length > 0
    && isNonNegativeInteger(value.x)
    && isNonNegativeInteger(value.y);
}

function isCamera(value: unknown): value is Camera {
  return isObject(value) && isMapMarker(value)
    && Array.isArray(value.areas) && value.areas.length > 0 && value.areas.length <= AREA_COUNT
    && value.areas.every(area => isNonNegativeInteger(area) && area < AREA_COUNT);
}

function isDirection(value: unknown): value is Direction {
  return value === '←' || value === '→' || value === '↑' || value === '↓'
    || value === '↖' || value === '↗' || value === '↙' || value === '↘';
}

function isMapPoint(value: unknown): value is [number, number] {
  return Array.isArray(value) && value.length === 2 && value.every(isNonNegativeInteger);
}

function isJunctionSign(value: unknown): value is JunctionSign {
  return isObject(value) && isMapMarker(value)
    && isNonNegativeInteger(value.display_id) && value.display_id > 0
    && Array.isArray(value.branches) && value.branches.length >= 2 && value.branches.length <= 4
    && value.branches.every(isDirection)
    && Array.isArray(value.branch_labels) && value.branch_labels.length === value.branches.length
    && (new Set(value.branches).size === value.branches.length
      || (value.branch_labels.every(label => typeof label === 'string' && label.trim().length > 0)
        && new Set(value.branch_labels).size === value.branch_labels.length))
    && value.branch_labels.every(label => label === null || typeof label === 'string')
    && (value.recommended_branch === undefined || (isDirection(value.direction)
      && isNonNegativeInteger(value.recommended_branch) && value.recommended_branch < value.branches.length
      && value.branches[value.recommended_branch] === value.direction))
    && (value.route_counts === undefined || (Array.isArray(value.route_counts)
      && value.route_counts.length === value.branches.length && value.route_counts.every(isNonNegativeInteger)))
    && isMapPoint(value.decision_point) && isMapPoint(value.arrival_point)
    && (value.decision_point[0] !== value.arrival_point[0] || value.decision_point[1] !== value.arrival_point[1])
    && (value.decision_point[0] !== value.x || value.decision_point[1] !== value.y)
    && (value.direction === null || (isDirection(value.direction) && value.branches.includes(value.direction)));
}

function isOpeningQueue(value: unknown): value is MapSnapshot['opening_queue'] {
  return value === null || (isObject(value)
    && isNonNegativeInteger(value.area) && value.area < AREA_COUNT
    && isNonNegativeInteger(value.waiting) && value.waiting > 0);
}

function isCount(value: unknown): value is number | null {
  return value === null || isNonNegativeInteger(value);
}

function isGateFlow(value: unknown): value is MapSnapshot['gate_flow'] {
  return value === null || (isObject(value)
    && isNonNegativeInteger(value.entered) && isNonNegativeInteger(value.exited)
    && value.entered >= value.exited);
}

function isMapSnapshot(value: unknown): value is MapSnapshot {
  return isObject(value)
    && isNonNegativeInteger(value.revision)
    && typeof value.simulator === 'boolean'
    && (value.junction_test === undefined || typeof value.junction_test === 'boolean')
    && typeof value.running === 'boolean'
    && typeof value.mqtt_connected === 'boolean'
    && Array.isArray(value.counts) && value.counts.length === AREA_COUNT && value.counts.every(isCount)
    && isCount(value.total)
    && isGateFlow(value.gate_flow)
    && isOpeningQueue(value.opening_queue)
    && (value.entrance_counts == null || (Array.isArray(value.entrance_counts)
      && value.entrance_counts.length === AREA_COUNT && value.entrance_counts.every(isNonNegativeInteger)))
    && Array.isArray(value.cameras) && value.cameras.length <= AREA_COUNT && value.cameras.every(isCamera)
    && Array.isArray(value.signs) && value.signs.length <= MAX_ENTRIES && value.signs.every(isJunctionSign);
}

export function decodeMapSnapshot(payload: unknown): MapSnapshot | null {
  if (typeof payload !== 'string' || payload.length > MAX_MESSAGE_LENGTH) return null;
  try {
    const value: unknown = JSON.parse(payload);
    return isMapSnapshot(value) ? value : null;
  } catch {
    return null;
  }
}
