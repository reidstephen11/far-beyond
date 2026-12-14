import type { ClearingDef, MapDef, PoiDef, TrackDef } from '../../sim/world/mapTypes';
import { anchor, sand } from './telegraphKit';
import {
  CREEK_A_FORD,
  CREEK_B_FORD,
  MOUTH_CROSSING,
  SEA_EDGE,
  TIP_PLAIN,
  beach,
  ferryRoad,
  lockerbieTrack,
  tipCreeks,
  tipLevels,
} from './tipRoute';

/**
 * Episode 4, The Tip: from the Jardine ferry landing north to the car park at the end of the
 * road (docs/PLAN-tip.md). Sand and the sea: a sandy road down to the coast, a beach with a
 * creek mouth to cross, one camp behind the dunes, and a narrow red-dirt track through the
 * Lockerbie rainforest. About 2.2 km of route on a 1 × 2 km map, with the sea along the east.
 * Coordinates in metres: x = east, z = south (north is -z).
 */

const tracks: TrackDef[] = [
  {
    id: 'ferry-road',
    name: 'Ferry road',
    points: ferryRoad,
    width: 4,
    ...sand,
    rough: { bumps: 0.06, swells: 0.2, potholes: 1.5, potholeDepth: 0.15, washouts: 1, washoutDepth: 0.2 },
    routeHint: 'Soft sand ahead on the beach: let the tyres down to 18 psi',
  },
  {
    id: 'beach',
    name: 'The beach',
    points: beach,
    width: 5,
    ...sand,
    smooth: 10,
    camber: 0,
    rough: { bumps: 0.04, swells: 0.08 },
    routeHint: 'Along the beach to the creek mouth: cross on the pale sand bar, where it is shallow',
  },
  {
    id: 'lockerbie-track',
    name: 'Lockerbie track',
    points: lockerbieTrack,
    width: 3.2,
    ...sand,
    surface: 'dirt',
    smooth: 5,
    rough: { bumps: 0.1, swells: 0.22, potholes: 2, potholeDepth: 0.2, washouts: 3, washoutDepth: 0.35 },
    routeHint: 'Narrow red dirt through the rainforest, with washouts and two small creeks',
  },
];

const pois: PoiDef[] = [
  {
    id: 'ferry-landing',
    name: 'Jardine ferry landing',
    kind: 'campsite',
    x: -40,
    z: 958,
    radius: 26,
    reset: { x: -40, z: 948, headingDeg: 0 },
    note: 'The north bank of the Jardine River',
  },
  {
    id: 'the-beach',
    name: 'The beach',
    kind: 'feature',
    x: 313,
    z: 570,
    radius: 18,
    note: 'Soft sand down to the sea',
  },
  {
    id: 'creek-mouth',
    name: 'The creek mouth',
    kind: 'feature',
    x: MOUTH_CROSSING[0],
    z: MOUTH_CROSSING[1] + 30,
    radius: 16,
    note: 'Cross on the sand bar',
  },
  {
    id: 'dune-camp',
    name: 'Dune camp',
    kind: 'campsite',
    x: 210,
    z: 36,
    radius: 18,
    reset: { x: 212, z: 32, headingDeg: 0 },
    note: 'Behind the dunes: the only camp',
  },
  {
    id: 'lockerbie',
    name: 'Lockerbie rainforest',
    kind: 'feature',
    x: 190,
    z: -30,
    radius: 16,
    note: 'Narrow red dirt under the rainforest',
  },
  {
    id: 'tip-car-park',
    name: 'The Tip car park',
    kind: 'campsite',
    x: 10,
    z: -958,
    radius: 18,
    reset: { x: 10, z: -958, headingDeg: 0 },
    note: 'The end of the road: the walk to the Tip starts here',
  },
];

/** Open woodland over the heath south of the creek mouth; north of it, rainforest. */
const woodland: ClearingDef[] = [];
for (let z = 200; z <= 1000; z += 100)
  for (let x = -500; x <= 200; x += 100) woodland.push({ x, z, radius: 90 });

/** The beach itself, from the road's end to the camp, kept clear of trees. */
const beachClear: ClearingDef[] = [];
for (let z = 600; z >= 60; z -= 45) beachClear.push({ x: SEA_EDGE - 30, z, radius: 40 });

export const tipMap: MapDef = {
  id: 'tip',
  name: 'The Tip',
  seed: 19861129,
  width: 1024,
  length: 2048,
  wall: [500, 1012],
  floor: [
    [-1024, TIP_PLAIN],
    [1024, TIP_PLAIN],
  ],
  floorAlong: 'z',
  noise: {
    macroAmplitude: 0.8,
    macroScale: 420,
    midAmplitude: 0.35,
    midScale: 120,
    detailAmplitude: 0.05,
    detailScale: 6,
    creekCalm: 30,
  },
  border: {
    width: 70,
    height: 8,
    forested: true,
    gaps: [
      { x: -40, z: 1024, radius: 90 },
      { x: 10, z: -1024, radius: 90 },
      // The sea runs along the whole east side: no border there.
      ...Array.from({ length: 30 }, (_, k) => ({ x: 512, z: -1100 + k * 76, radius: 120 })),
      ...tipCreeks
        .filter((c) => c.id !== 'sea')
        .map((c) => ({ x: c.points[0].x, z: c.points[0].z, radius: 60 })),
    ],
  },
  horizon: {
    base: 8,
    relief: 6,
    coastPlain: 300,
    // South to north with the sea to the east; past the map the coast turns west round the
    // Tip, so the sea lies north as well.
    coast: [
      [SEA_EDGE + 15, 40000],
      [SEA_EDGE + 15, 1200],
      [SEA_EDGE + 15, -1150],
      [200, -1500],
      [-1200, -1750],
      [-6000, -2300],
      [-40000, -3000],
    ],
    hills: [],
    ridges: [],
    valleys: [],
    woodland: [{ x: 0, z: 4000, radius: 3500 }],
  },
  scarps: [],
  hills: [],
  ridges: [],
  flats: [
    { id: 'ferry-landing', x: -40, z: 958, radius: 26, blend: 18, height: TIP_PLAIN },
    { id: 'dune-camp', x: 210, z: 36, radius: 14, blend: 10, height: TIP_PLAIN },
    { id: 'tip-car-park', x: 10, z: -958, radius: 16, blend: 12, height: TIP_PLAIN },
  ],
  creeks: tipCreeks,
  tracks,
  patches: [],
  bogs: [],
  gullies: [],
  finds: [],
  pois,
  props: [],
  boulders: [
    // Rocks at the back of the beach either side of the creek mouth: something to winch to
    // where there are no trees.
    anchor(292, MOUTH_CROSSING[1] + 30),
    anchor(292, MOUTH_CROSSING[1] - 32),
    // One above each rainforest ford.
    anchor(CREEK_A_FORD[0] - 4, CREEK_A_FORD[1] - 20),
    anchor(CREEK_B_FORD[0] - 4, CREEK_B_FORD[1] - 20),
  ],
  tors: [],
  fallenTrees: [],
  vegetation: {
    flora: 'tropical',
    woodland,
    // As dense as the CREB's rainforest north of the creek mouth.
    maxTreeDensity: 1.3,
    ashBelow: 0,
    snowGumAbove: 1000,
    patchScale: 160,
    trackClearance: 2.5,
    boulderDensity: 0.0006,
    termiteMounds: 6,
    clearings: [
      { x: -40, z: 958, radius: 44 },
      { x: 210, z: 36, radius: 30 },
      { x: 10, z: -958, radius: 30 },
      ...beachClear,
    ],
  },
  palette: {
    // Red dirt on the Lockerbie track; pale sand on the beach.
    dirtTrack: '#9A5B3E',
    dirtDark: '#6E3F2B',
    grassDry: '#B9A96E',
    grassSage: '#8C9A6B',
    sand: '#ECE2C9',
    mud: '#6E5A48',
    waterShallow: '#7DB7AE',
    waterDeep: '#1B4A57',
  },
  clayBanks: false,
  muddyEdges: false,
  spawnCampsite: 'ferry-landing',
};

/** Heights the tests check against. */
export const tipMapLevels = { plain: TIP_PLAIN, ...tipLevels };
