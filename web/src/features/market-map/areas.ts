import type { Camera } from '../../live-map/protocol.ts';

// Distinct counting areas and sample walkways on the 1050 × 668 map.
export type Point = [number, number];

interface CountingArea {
  name: string;
  coverage: Point[] | null;
  labelPosition: Point;
  aisles: [Point, Point][];
  queueAisle?: [Point, Point];
  entranceAisle?: [Point, Point];
}

// Shared edges keep the café junction flush with its neighboring zones.
const a1CafeEdge: Point[] = [[366, 280], [366, 296], [360, 321], [349, 341], [338, 355]];
const a3CafeEdge: Point[] = [[534, 349], [520, 349], [513, 344], [518, 324]];
const a5CafeEdge: [Point, Point, Point] = [[330, 361], [345, 354], [348, 372]];
const a6CafeEdge: Point[] = [a5CafeEdge[2], [365, 368], [393, 370], [425, 377]];
const a7CafeEdge: Point[] = [[482, 369], [507, 360], [529, 357]];

// A1 is a single walking corridor from the stall 1 end of Kauppakatu
// to the aisle next to stall 9. Allow a small band over the stall fronts
// for people browsing, but keep the adjoining café junction in its own zone.
const stall1To9Aisle: Point[] = [
  [176, 167], [201, 180], [232, 195], [263, 211], [295, 228], [329, 244],
  [353, 262], ...a1CafeEdge,
  [320, 348], [325, 328], [331, 308], [334, 293], [337, 288], [315, 285],
  [285, 269], [255, 246], [222, 225], [193, 211], [162, 203],
];
// Count the walkable junction around the café, not the café itself.
const cafeFrontage: Point[] = [
  ...[...a1CafeEdge].reverse(),
  [384, 280], [374, 317], [505, 347], [511, 320],
  ...[...a3CafeEdge].reverse(),
  ...[...a7CafeEdge].reverse(),
  [460, 375],
  ...[...a6CafeEdge].reverse(),
  a5CafeEdge[1], a5CafeEdge[0],
];
const fountainNorthEdge: Point[] = [
  [62, 374], [150, 374], [159, 373], [174, 351], [187, 337], [210, 334],
  [230, 329], [260, 340], [284, 352], [307, 362], a5CafeEdge[0], a5CafeEdge[1],
];

// Exact shared edge across the walking aisle just north of stalls 14/15.
const a5A6Handoff: [Point, Point] = [a5CafeEdge[2], [324, 380]];

// Keep the fountain coverage on the outer side of the inner stall row.
const fountainToCentral: Point[] = [
  ...a5A6Handoff, [309, 386], [294, 410], [282, 429], [270, 449],
  [254, 482], [252, 505], [257, 538], [274, 579], [264, 593], [264, 619],
];

// Central camera: trace the walking corridors, allowing a small amount of
// frontage for browsers rather than coloring whole stall blocks.
const northGateAisle: Point[] = [
  [523, 307], [533, 300], [550, 284], [575, 273],
  [597, 264], [608, 265], [614, 250], [646, 250], [650, 268], [660, 288],
  [677, 298], [683, 321], [680, 346], [674, 366], [659, 366], [663, 346],
  [647, 329], [632, 320], [614, 319], [591, 320], [570, 335], [550, 346],
  ...a3CafeEdge,
];
const centralSouthAisle: Point[] = [
  ...a6CafeEdge, [435, 397], [442, 414], [440, 436], [439, 459],
  [438, 483], [433, 510], [426, 534], [415, 553], [403, 568], [389, 587],
  [380, 612], [337, 612], [330, 596], [333, 576], [352, 555], [373, 544],
  [387, 523], [393, 499], [394, 477], [393, 452], [393, 430], [394, 413],
  [392, 390], [366, 382], [338, 386], a5A6Handoff[1],
];
// A7 follows the aisle between the two rows from stalls 34 through 46.
// Stop at stall 40's frontage; do not loop behind it toward the sauna.
const stall34To46Aisle: Point[] = [
  ...a7CafeEdge, [539, 369], [540, 392], [545, 413],
  [558, 434], [575, 450], [598, 468], [625, 483], [648, 491], [671, 497],
  [679, 513], [676, 548], [662, 551], [638, 546], [609, 545], [582, 537],
  [558, 528], [535, 515], [517, 499], [503, 480], [491, 455], [482, 430],
  [480, 405],
];

export const areas: CountingArea[] = [
  {
    name: 'Stalls 1–9 walking aisle',
    labelPosition: [238, 222],
    coverage: stall1To9Aisle,
    entranceAisle: [[178, 183], [199, 193]],
    aisles: [[[185, 194], [214, 203]], [[244, 224], [274, 237]], [[288, 246], [318, 261]],
      [[349, 298], [345, 316]], [[342, 326], [331, 344]]],
  },
  {
    name: 'Café frontage (count only)',
    labelPosition: [410, 335],
    coverage: cafeFrontage,
    aisles: [[[371, 302], [370, 325]], [[389, 332], [420, 337]], [[442, 341], [484, 349]]],
    queueAisle: [[371, 299], [370, 329]],
  },
  {
    name: 'North gate and north stalls aisle',
    labelPosition: [595, 300],
    coverage: northGateAisle,
    entranceAisle: [[631, 256], [629, 279]],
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
    entranceAisle: [[178, 497], [193, 479]],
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
    name: 'Stalls 34–46 market aisle',
    labelPosition: [591, 491],
    coverage: stall34To46Aisle,
    aisles: [[[511, 377], [516, 412]], [[519, 425], [543, 458]], [[551, 474], [579, 493]],
      [[592, 504], [624, 518]], [[634, 521], [667, 528]]],
  },
  {
    name: 'Stage and theatre entrance',
    entranceAisle: [[936, 586], [915, 581]],
    labelPosition: [858, 597],
    coverage: [[685, 430], [971, 430], [971, 619], [685, 619]],
    aisles: [[[714, 458], [849, 458]], [[794, 506], [848, 483]], [[859, 567], [940, 565]]],
  },
];


// Keep map camera areas separate from the underlying MQTT slots.
export function cameraForMap(camera: Camera): Camera {
  return { ...camera, areas: camera.areas.filter(id => areas[id]?.coverage != null) };
}
