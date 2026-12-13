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
// to the aisle next to stall 9. Allow a small band over the stall fronts
// for people browsing, but leave the fork and the adjacent road unzoned.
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

// Exact shared edge across the walking aisle just north of stalls 14/15.
const a5A6Handoff: [Point, Point] = [[348, 372], [324, 380]];

// Keep the fountain coverage on the outer side of the inner stall row.
const fountainToCentral: Point[] = [
  ...a5A6Handoff, [309, 386], [294, 410], [282, 429], [270, 449],
  [254, 482], [252, 505], [257, 538], [274, 579], [264, 593], [264, 619],
];

// Central camera: trace the walking corridors, allowing a small amount of
// frontage for browsers rather than coloring whole stall blocks.
const northGateAisle: Point[] = [
  [513, 344], [518, 324], [523, 307], [533, 300], [550, 284], [575, 273],
  [597, 264], [608, 265], [614, 250], [646, 250], [650, 268], [660, 288],
  [677, 298], [683, 321], [680, 346], [674, 366], [659, 366], [663, 346],
  [647, 329], [632, 320], [614, 319], [591, 320], [570, 335], [550, 346],
  [534, 349], [520, 349],
];
const centralSouthAisle: Point[] = [
  a5A6Handoff[0], [365, 368], [393, 370], [425, 377], [435, 397], [442, 414], [440, 436], [439, 459],
  [438, 483], [433, 510], [426, 534], [415, 553], [403, 568], [389, 587],
  [380, 612], [337, 612], [330, 596], [333, 576], [352, 555], [373, 544],
  [387, 523], [393, 499], [394, 477], [393, 452], [393, 430], [394, 413],
  [392, 390], [366, 382], [338, 386], a5A6Handoff[1],
];
const marketRingAisle: Point[] = [
  [492, 365], [512, 361], [526, 367], [533, 391], [537, 413], [552, 436],
  [570, 455], [592, 472], [622, 485], [648, 493], [674, 493], [685, 510],
  [685, 559], [672, 574], [644, 577], [613, 567], [589, 561], [565, 557],
  [547, 553], [546, 541], [561, 541], [585, 547], [614, 549], [646, 556],
  [669, 553], [675, 538], [665, 521], [641, 516], [612, 506], [585, 492],
  [560, 482], [541, 466], [523, 449], [510, 430], [497, 419], [492, 400],
  [492, 381],
];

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
    name: 'North gate and north stalls aisle',
    labelPosition: [595, 300],
    coverage: northGateAisle,
    aisles: [[[528, 329], [543, 315]], [[563, 305], [605, 292]], [[623, 275], [628, 302]],
      [[646, 308], [668, 338]]],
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
    name: 'Central aisle toward Hämeenkatu',
    labelPosition: [392, 550],
    coverage: centralSouthAisle,
    aisles: [[[350, 375], [383, 376]], [[412, 393], [417, 420]], [[417, 431], [419, 477]], [[419, 489], [408, 532]],
      [[400, 546], [382, 570]], [[365, 575], [352, 600]]],
  },
  {
    name: 'Market ring and sauna approach',
    labelPosition: [591, 482],
    coverage: marketRingAisle,
    aisles: [[[512, 378], [518, 411]], [[528, 431], [552, 458]], [[575, 477], [608, 493]],
      [[632, 503], [666, 515]], [[657, 562], [617, 559]], [[603, 555], [561, 548]]],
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
