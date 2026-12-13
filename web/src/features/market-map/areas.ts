// Distinct counting areas and sample walkways on the 1050 × 668 map.
export type Point = [number, number];

interface CountingArea {
  name: string;
  coverage: Point[];
  labelPosition: Point;
  aisles: [Point, Point][];
  queueAisle?: [Point, Point];
}

// C1 shares these edges across its counting zones. Follow the gaps between
// stalls instead of cutting through the stall rows or the fountain.
const northwestToInfo: Point[] = [
  [278, 145], [278, 183], [264, 208], [247, 234], [269, 252],
  [253, 280], [245, 285], [237, 300], [236, 319], [244, 330], [255, 345],
];
const northwestToFountain: Point[] = [
  [62, 374], [150, 374], [159, 373], [174, 351], [187, 337],
  [210, 334], [231, 329], [255, 345],
];
const infoToFountain: Point[] = [[255, 345], [263, 350], [270, 372]];

// Between the Raatihuone stall row and the central aisle. A5 and A6
// use the same edge in opposite directions, so no cells overlap or go missing.
const fountainToCentral: Point[] = [
  [270, 372], [270, 415], [258, 455], [252, 505], [257, 538],
  [274, 579], [264, 593], [264, 619],
];
const reversed = (points: Point[]) => [...points].reverse();

export const areas: CountingArea[] = [
  {
    name: 'Kauppakatu and northwest stalls',
    labelPosition: [205, 279],
    coverage: [[62, 145], ...northwestToInfo, ...reversed(northwestToFountain).slice(1)],
    aisles: [[[185, 196], [204, 195]], [[212, 214], [232, 220]], [[193, 330], [230, 325]]],
  },
  {
    name: 'Donut cafe west and entrance aisle',
    labelPosition: [320, 261],
    coverage: [[337, 164], [437, 239], [437, 372], ...reversed(infoToFountain), ...reversed(northwestToInfo).slice(1)],
    aisles: [[[332, 275], [352, 323]], [[329, 352], [402, 352]], [[372, 358], [406, 358]]],
    queueAisle: [[352, 285], [365, 328]],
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
    coverage: [...northwestToFountain, ...infoToFountain.slice(1, -1), ...fountainToCentral, [62, 619]],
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

