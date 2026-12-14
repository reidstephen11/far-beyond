import type { XZ } from '../../sim/world/mapTypes';

/**
 * Waypoints of the CREB Track episode, south to north as on the real track. Coordinates
 * in metres: x = east, z = south (north is -z). Heights are pinned where tracks meet, at
 * creek crossings and on the designed climbs; elsewhere the track follows the ground.
 */
export type Waypoint = readonly [number, number] | readonly [number, number, number];

/**
 * Daintree Village north to the south bank of the Daintree River, over a spur off the
 * range (crebStretches' `stretchHills`). The heights follow that ground: a low-range ramp
 * onto a bench, the crawl step on it, a steeper locker pinch to the top, then down to
 * the winch bog in the hollow before the river.
 */
export const upperDaintreeRoad: Waypoint[] = [
  [-60, 1862, 8],
  [-80, 1826, 9],
  [-90, 1789, 7.5],
  [-74, 1752, 15.5],
  [-50, 1712, 18.5],
  [-38, 1678, 20],
  [-33, 1660, 22],
  [-30, 1642, 28],
  [-48, 1610, 29.5],
  [-72, 1582, 19.5],
  [-70, 1550, 10.5],
  [-40, 1532, 6],
];

/**
 * Across the Daintree River downstream of the straight line, over the gravel bar, weaving
 * between the boulders and scour holes on it.
 */
export const daintreeCrossing: Waypoint[] = [
  [-40, 1532, 6],
  [-10, 1514],
  [8, 1498],
  [13.5, 1484],
  [1.5, 1474],
  [8, 1463],
  [-4.5, 1453],
  [-4, 1442],
  [-10, 1426, 6],
];

/** Broken shelf on the far bank, then a muddy left edge and the split at the spur. */
export const paddockRoad: Waypoint[] = [
  [-10, 1426, 6],
  [-13, 1417, 6.55],
  [-17, 1405, 9.2],
  [-19, 1389, 13.6],
  [-15, 1374, 17],
  [-9, 1358, 21.9],
  [1, 1336, 26.5],
  [10, 1314, 32.8],
  [11, 1298, 36],
];

/**
 * Big Red: worn into the red clay of the spur, wandering across the face where the wheels
 * found the easiest line rather than graded straight up it.
 */
export const bigRed: Waypoint[] = [
  [11, 1298, 36],
  [8, 1282],
  [5, 1266],
  [9, 1252],
  [17, 1238],
  [23, 1222],
  [24, 1208],
  [19, 1195],
  [13, 1184],
  [10, 1172],
  [3, 1162],
  [-4, 1152],
  [-11, 1138, 90],
];

/**
 * The west line round Big Red. It is longer than the face, levels off for a bog,
 * then climbs the spur's west flank in pinches as steep as the face itself, over its
 * shoulder and down onto the top of Big Red.
 */
export const bigRedBypass: Waypoint[] = [
  [-9, 1358, 21.9],
  [-55, 1345, 25.5],
  [-91, 1309, 28.5],
  [-102, 1284, 34.5],
  [-110, 1260, 36.5],
  [-114, 1232, 45.5],
  [-108, 1204, 52],
  [-90, 1172, 63.5],
  [-60, 1148, 78.5],
  [-32, 1126, 92],
  [-11, 1138, 90],
];

/** North along the crest of the range through the rainforest to Roaring Meg Creek. */
export const crebRidge: Waypoint[] = [
  [-11, 1138, 90],
  [5, 1076],
  [-36, 1028],
  [-8, 960],
  [-40, 890],
  [-12, 820],
  [-34, 770],
  [-16, 727],
  [-5, 670],
  [-44, 620],
  [-21, 565],
  [4, 530],
  [35, 508, 122.3],
];

/** Out of Roaring Meg's gorge and up the spur to the foot of Bob's Hill. */
export const roaringMegClimb: Waypoint[] = [
  [35, 508, 122.3],
  [32, 473],
  [-6, 443],
  [-31, 392],
  [-9, 331],
  [2, 273],
  [-24, 230, 131.5],
];

/** Bob's Hill: the steep, rutted, rocky pinch near halfway. */
export const bobsHill: Waypoint[] = [
  [-24, 230, 131.5],
  [-21, 186, 132],
  [-20, 143, 149],
  [-18, 100, 146.5],
  [-9, 62, 140.5],
];

/** Along the top of the range to the lookout. The sideling is built out over the drop. */
export const rangeTop: Waypoint[] = [
  [-9, 62, 140.5],
  [18, 19],
  [-12, -40, 152.13],
  [22, -100, 147.12],
  [-19, -159],
  [-9, -214],
  [-4, -263, 130],
];

/** The long steep descent towards Wujal Wujal, concreted on its steepest pinches. */
export const concreteDescent: Waypoint[] = [
  [-4, -263, 130],
  [29, -304, 116],
  [48, -349, 99],
  [16, -385, 86],
  [-35, -396, 81],
  [-72, -416, 70],
  [-63, -455, 55],
  [-21, -486, 47],
  [10, -517, 35],
];

/** Through Donovan's Creek and down to the Bloomfield River bridge. */
export const donovansCreek: Waypoint[] = [
  [10, -517, 35],
  [32, -544],
  [52, -566],
  [61, -577],
  [65, -613, 12],
  [76, -670, 7.6],
  [92, -708, 7.5],
];

/** Over the Bloomfield River. */
export const bloomfieldBridge: Waypoint[] = [
  [92, -708, 7.5],
  [105, -755],
  [115, -804, 7.5],
];

/** The Bloomfield Track north through Rossville and across the Little Annan to the Lions Den. */
export const bloomfieldTrack: Waypoint[] = [
  [115, -804, 7.5],
  [124, -848],
  [115, -890],
  [74, -948],
  [20, -980],
  [-60, -1050],
  [-110, -1130],
  [-120, -1220],
  [-90, -1310],
  [-20, -1380],
  [60, -1440],
  [150, -1500],
  [210, -1580],
  [220, -1670],
  [170, -1750],
  [90, -1810],
  [20, -1831],
  [-42, -1841],
  [-77, -1864],
  [-40, -1898],
  [40, -1946],
  [80, -1993],
  [96, -2036],
];

/** Side tracks to the waterfalls. */
export const roaringMegFallsTrack: Waypoint[] = [
  [32, 473],
  [62, 479],
  [84, 486],
];

export const wujalFallsTrack: Waypoint[] = [
  [76, -670],
  [23, -668],
  [-32, -663],
  [-79, -658],
  [-102, -657],
];

/** Strip the pinned heights: the 2D line. */
export const flat = (w: readonly Waypoint[]): XZ[] => w.map((p) => [p[0], p[1]] as const);
