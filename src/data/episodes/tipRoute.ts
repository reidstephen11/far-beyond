import type { CreekDef } from '../../sim/world/mapTypes';
import type { Waypoint } from './crebRoute';

/**
 * Waypoints and water of The Tip (docs/PLAN-tip.md): from the Jardine ferry landing north to
 * the car park at the end of the road. Coordinates in metres: x = east, z = south (north is
 * -z). The sea is on the east, at height 0 to meet the horizon's sea; the plain behind the
 * beach stands about 5 m. The sea is a very wide still "creek" along the east edge, whose bed
 * shelves gently out from the water's edge as a beach does.
 */
export const TIP_PLAIN = 5;

export const tipLevels = {
  sea: 0,
  /** The creek mouth at the beach, and the two rainforest creeks where the track fords them. */
  mouth: 0,
  creekA: 2.6,
  creekB: 2.9,
} as const;
const W = tipLevels;

/** The sea's centre line, its half width and its depth there: its water's edge is at x = 330. */
export const SEA_X = 470;
export const SEA_HALF = 140;
export const SEA_EDGE = SEA_X - SEA_HALF;

// --- The ferry landing to the coast ---------------------------------------------------------

/** From the ferry landing north through the heath, then east down to the beach. */
export const ferryRoad: Waypoint[] = [
  [-40, 948, TIP_PLAIN],
  [-34, 900],
  [-18, 830],
  [15, 760],
  [70, 705],
  [140, 668],
  [210, 640],
  [262, 618],
  [292, 596],
];

// --- The beach and the creek mouth ----------------------------------------------------------

/** Where the beach track crosses the creek mouth (on the sand bar), and the bar's depth. */
export const MOUTH_CROSSING: readonly [number, number] = [318, 145];
export const MOUTH_BAR_DEPTH = 0.35;

/**
 * Along the beach about 10 m above the water's edge, over the creek mouth on its bar, and
 * inland behind the dunes to the camp.
 */
export const beach: Waypoint[] = [
  [292, 596],
  [313, 570],
  [320, 520],
  [321, 440],
  [321, 360],
  [320, 280],
  [319, 200],
  [318, 165],
  [318, 145],
  [318, 125],
  [306, 100],
  [282, 76],
  [248, 56],
  [215, 42, TIP_PLAIN],
];

// --- The Lockerbie rainforest track -------------------------------------------------------

/** Where each rainforest creek crosses the track: [x, z]. */
export const CREEK_A_FORD: readonly [number, number] = [116, -265];
export const CREEK_B_FORD: readonly [number, number] = [43, -640];

/**
 * North from the camp through the Lockerbie rainforest to the car park: narrow red dirt, two
 * small creeks and washouts. The fords are pinned to the creek beds.
 */
export const lockerbieTrack: Waypoint[] = [
  [215, 42, TIP_PLAIN],
  [190, -30],
  [160, -120],
  [133, -210],
  [122, -248],
  [CREEK_A_FORD[0], CREEK_A_FORD[1], W.creekA - 0.3],
  [110, -282],
  [100, -320],
  [80, -420],
  [60, -520],
  [49, -610],
  [CREEK_B_FORD[0], CREEK_B_FORD[1], W.creekB - 0.3],
  [40, -670],
  [35, -720],
  [25, -820],
  [15, -900],
  [10, -948, TIP_PLAIN],
];

// --- The water --------------------------------------------------------------------------------

export const tipCreeks: CreekDef[] = [
  {
    // The sea, south to north along the east edge and on past the map. Still water with a
    // gently shelving sandy bed: 3 m deep 140 m out, about 1 in 23 at the water's edge.
    id: 'sea',
    name: 'The sea',
    points: [
      { x: SEA_X, z: 1300, water: W.sea, halfWidth: SEA_HALF, depth: 3, bankSlope: 0.05, bed: 'sand' },
      { x: SEA_X, z: -1300, water: W.sea, halfWidth: SEA_HALF, depth: 3, bankSlope: 0.05, bed: 'sand' },
    ],
    // The beach rises from the water's edge at 1 in 20 for 110 m, to the plain (`valley`
    // counts from the centre line).
    valley: SEA_HALF + 110,
    sandBank: 40,
    bankRough: 0,
  },
  {
    // A creek running out across the beach into the sea. The beach track crosses its mouth on
    // a sand bar; off the bar the bed is soft and deeper. Its current runs to the sea, so it
    // pushes a car going north to its right, towards the deep water.
    id: 'mouth-creek',
    name: 'The creek mouth',
    points: [
      { x: -500, z: 110, water: W.mouth + 3, halfWidth: 4, depth: 0.8, bankSlope: 0.4, bed: 'sand' },
      { x: 0, z: 128, water: W.mouth + 1.6, halfWidth: 5, depth: 0.9, bankSlope: 0.3, bed: 'sand' },
      { x: 200, z: 140, water: W.mouth + 0.5, halfWidth: 7, depth: 1, bankSlope: 0.2, bed: 'sand' },
      { x: 300, z: 145, water: W.mouth + 0.05, halfWidth: 10, depth: 1.1, bankSlope: 0.1, bed: 'sand' },
      { x: 420, z: 150, water: W.mouth, halfWidth: 12, depth: 1.1, bankSlope: 0.1, bed: 'sand' },
    ],
    valley: 30,
    flow: 0.4,
    sandBank: 6,
    bankRough: 0,
    softBed: true,
    clear: true,
    bars: [
      {
        x: MOUTH_CROSSING[0],
        z: MOUTH_CROSSING[1],
        radiusX: 8,
        radiusZ: 14,
        rotationDeg: 0,
        depth: MOUTH_BAR_DEPTH,
      },
    ],
  },
  {
    // A small creek through the rainforest, out to the sea.
    id: 'creek-a',
    name: 'Rainforest creek',
    points: [
      { x: -500, z: -240, water: W.creekA + 0.8, halfWidth: 2.5, depth: 0.4, bankSlope: 0.35, bed: 'gravel' },
      {
        x: CREEK_A_FORD[0],
        z: CREEK_A_FORD[1],
        water: W.creekA,
        halfWidth: 3,
        depth: 0.4,
        bankSlope: 0.3,
        bed: 'gravel',
      },
      { x: 300, z: -275, water: W.sea + 0.4, halfWidth: 3.5, depth: 0.5, bankSlope: 0.3, bed: 'sand' },
      { x: 360, z: -280, water: W.sea, halfWidth: 4, depth: 0.5, bankSlope: 0.3, bed: 'sand' },
    ],
    valley: 14,
    flow: 0.5,
    bankRough: 0.1,
  },
  {
    // The second rainforest creek.
    id: 'creek-b',
    name: 'Rainforest creek',
    points: [
      { x: -500, z: -620, water: W.creekB + 0.9, halfWidth: 2.5, depth: 0.4, bankSlope: 0.35, bed: 'gravel' },
      {
        x: CREEK_B_FORD[0],
        z: CREEK_B_FORD[1],
        water: W.creekB,
        halfWidth: 3,
        depth: 0.45,
        bankSlope: 0.3,
        bed: 'gravel',
      },
      { x: 300, z: -655, water: W.sea + 0.4, halfWidth: 3.5, depth: 0.5, bankSlope: 0.3, bed: 'sand' },
      { x: 360, z: -660, water: W.sea, halfWidth: 4, depth: 0.5, bankSlope: 0.3, bed: 'sand' },
    ],
    valley: 14,
    flow: 0.5,
    bankRough: 0.1,
  },
];
