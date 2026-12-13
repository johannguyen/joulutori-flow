// Distinct counting areas and sample walkways on the 1050 × 668 map.
export type Point = [number, number];

interface CountingArea {
  name: string;
  coverage: Point[];
  labelPosition: Point;
  aisles: [Point, Point][];
  queueAisle?: [Point, Point];
}

export const areas: CountingArea[] = [
  {
    name: 'Kauppakatu and northwest stalls',
    labelPosition: [246, 278],
    coverage: [[62, 164], [270, 164], [270, 391], [62, 391]],
    aisles: [[[185, 196], [204, 195]], [[212, 214], [232, 220]], [[194, 337], [263, 337]]],
  },
  {
    name: 'Donut cafe west and entrance aisle',
    labelPosition: [320, 261],
    coverage: [[270, 164], [337, 164], [437, 239], [437, 372], [270, 372]],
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
    coverage: [[62, 391], [270, 391], [270, 619], [62, 619]],
    aisles: [[[170, 413], [170, 456]], [[182, 446], [240, 448]], [[218, 469], [250, 466]]],
  },
  {
    name: 'Central aisles and Hämeenkatu',
    labelPosition: [347, 537],
    coverage: [[270, 372], [485, 372], [485, 619], [270, 619]],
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

