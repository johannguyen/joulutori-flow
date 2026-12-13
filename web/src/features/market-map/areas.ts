import type { Camera } from '../../live-map/protocol.ts';

// Distinct counting areas and sample walkways on the 1050 × 668 map.
export type Point = [number, number];

interface CountingArea {
  name: string;
  coverage: Point[] | null;
  labelPosition: Point;
  aisles: [Point, Point][];
  queueAisle?: [Point, Point];
}

// A1 is a single walking corridor from the stall 1 end of Kauppakatu
// to the aisle next to stall 9. Allow a small band over the stall fronts\n// for people browsing, but leave the fork and the adjacent road unzoned.
const stall1To9Aisle: Point[] = [
  [176, 167], [201, 180], [232, 195], [263, 211], [295, 228], [329, 244],
  [353, 262], [366, 280], [366, 296], [360, 321], [349, 341], [338, 355],
  [320, 348], [325, 328], [331, 308], [334, 293], [337, 288], [315, 285],
  [285, 269], [255, 246], [222, 225], [193, 211], [162, 203],
];
const fountainNorthEdge: Point[] = [
  [62, 374], [150, 374], [159, 373], [174, 351], [187, 337], [210, 334],
  [230, 329], [260, 340], [284, 352], [307, 362], [330, 361], [345, 354],
];

// C1 and C2 share this edge around the fountain and the inner stall row.
const fountainToCentral: Point[] = [
  [348, 372], [324, 380], [309, 386], [294, 410], [282, 429], [270, 449],
  [254, 482], [252, 505], [257, 538], [274, 579], [264, 593], [264, 619],
];
const reversed = (points: Point[]) => [...points].reverse();

export const areas: CountingArea[] = [
  {
    name: 'Stalls 1–9 walking aisle',
    labelPosition: [238, 222],
    coverage: stall1To9Aisle,
    aisles: [[[185, 194], [214, 203]], [[244, 224], [274, 237]], [[288, 246], [318, 261]],
      [[349, 298], [345, 316]], [[342, 326], [331, 344]]],
  },
  {
    name: 'Café junction transit',
    labelPosition: [393, 340],
    coverage: null,
    aisles: [],
    queueAisle: [[373, 300], [372, 332]],
  },
  {
    name: 'Donut cafe east and north stalls',
    labelPosition: [582, 308],
    coverage: [[437, 239], [685, 248], [685, 372], [437, 372]],
    aisles: [[[526, 315], [548, 301]], [[589, 296], [642, 296]], [[453, 351], [516, 351]]],
  },
  {
    name: 'Glögg restaurant and northeast stalls',
    labelPosition: [928, 352],
    coverage: [[685, 248], [971, 248], [971, 430], [685, 430]],
    aisles: [[[918, 320], [918, 389]], [[932, 346], [932, 395]], [[701, 359], [706, 406]]],
  },
  {
    name: 'Fountain and Raatihuone',
    labelPosition: [161, 443],
    coverage: [...fountainNorthEdge, ...fountainToCentral, [62, 619]],
    aisles: [[[170, 413], [170, 456]], [[182, 446], [240, 448]], [[218, 469], [250, 466]]],
  },
  {
    name: 'Central aisles and Hämeenkatu',
    labelPosition: [347, 537],
    coverage: [[485, 372], [485, 619], ...reversed(fountainToCentral)],
    aisles: [[[421, 384], [416, 491]], [[310, 565], [364, 553]], [[345, 577], [383, 568]]],
  },
  {
    name: 'Market ring and sauna',
    labelPosition: [565, 565],
    coverage: [[485, 372], [685, 372], [685, 619], [485, 619]],
    aisles: [[[572, 375], [623, 423]], [[537, 466], [588, 489]], [[593, 557], [656, 570]]],
  },
  {
    name: 'Stage and theatre entrance',
    labelPosition: [858, 597],
    coverage: [[685, 430], [971, 430], [971, 619], [685, 619]],
    aisles: [[[714, 458], [849, 458]], [[794, 506], [848, 483]], [[859, 567], [940, 565]]],
  },
];


// The existing MQTT slot still carries transit/queue occupancy for the total
// and recommendation engine, but is not a public map counting area.
export function cameraForMap(camera: Camera): Camera {
  return { ...camera, areas: camera.areas.filter(id => areas[id]?.coverage != null) };
}
