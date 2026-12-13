// Distinct counting areas and sample walkways on the 1050 × 668 map.
export type Point = [number, number];

interface CountingArea {
  name: string;
  coverage: Point[];
  labelPosition: Point;
  aisles: [Point, Point][];
  queueAisle?: [Point, Point];
}

// Trace the split at J01. A1 owns the shared entrance and the full aisle
// toward stall 9. A2 starts on the café side of the fork, not on the stall 9 aisle.
const stall9ToCafe: Point[] = [
  [379, 213], [374, 252], [370, 272], [367, 289], [359, 311], [353, 333], [345, 354],
];
const stall9ToFountain: Point[] = [
  [62, 374], [150, 374], [159, 373], [174, 351], [187, 337], [210, 334],
  [230, 329], [260, 340], [284, 352], [307, 362], [330, 361], [345, 354],
];
const cafeToFountain: Point[] = [[345, 354], [348, 372]];

// C1 and C2 share this edge around the fountain and the inner stall row.
const fountainToCentral: Point[] = [
  [348, 372], [324, 380], [309, 386], [294, 410], [282, 429], [270, 449],
  [254, 482], [252, 505], [257, 538], [274, 579], [264, 593], [264, 619],
];
const reversed = (points: Point[]) => [...points].reverse();

export const areas: CountingArea[] = [
  {
    name: 'Kauppakatu and stall 9 aisle',
    labelPosition: [238, 222],
    coverage: [[62, 145], [290, 145], ...stall9ToCafe, ...reversed(stall9ToFountain).slice(1)],
    aisles: [[[185, 194], [214, 203]], [[244, 224], [274, 237]], [[288, 246], [318, 261]],
      [[349, 298], [345, 316]], [[342, 326], [331, 344]]],
  },
  {
    name: 'Café-side aisle after J01',
    labelPosition: [393, 340],
    coverage: [[437, 239], [437, 372], ...reversed(cafeToFountain), ...reversed(stall9ToCafe).slice(1)],
    aisles: [[[372, 305], [373, 339]], [[375, 345], [399, 350]], [[400, 355], [425, 357]]],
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
    coverage: [...stall9ToFountain, ...fountainToCentral, [62, 619]],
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

