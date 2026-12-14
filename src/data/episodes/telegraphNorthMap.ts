import type { MapDef, PoiDef, PropDef, TrackDef } from '../../sim/world/mapTypes';
import { boulder } from '../courseKit';
import type { Waypoint } from './crebRoute';
import { anchor, bank, descendingLedge, sand, survivingPoles, woodlandGrid } from './telegraphKit';
import {
  CANAL_AIM_SIGN,
  CANAL_MARKERS,
  ELIOT_STOP,
  FRUIT_BAT_STOP,
  LONG_DRIVE_BOG,
  LONG_DRIVE_BOG_ANCHORS,
  LONG_DRIVE_BOG_ANCHOR_SIDE,
  LONG_DRIVE_BOG_ROUND,
  NOLANS_MARKER,
  NOLANS_MARKER_RADIUS,
  canalCreek,
  canalFarEdge,
  canalGullies,
  canalOldExit,
  canalToSam,
  eliotTrack,
  fruitBatTrack,
  cannibalCrossing,
  cannibalToCypress,
  cypressBridge,
  cypressDeck,
  longDrive,
  longDriveBog,
  mistakeCreek,
  mistakeLip,
  mistakeRut,
  mistakeToCannibal,
  mistakeWashout,
  nolansBrook,
  northCreeks,
  northLevels,
  samCrossing,
  samToMistake,
  turnoffRoad,
} from './telegraphNorthRoute';
import { PLAIN, sideOf } from './telegraphRoute';

/**
 * Episode 3, the northern Telegraph Track: from the Bamaga Road turn-off north to Nolans
 * Brook. The same sandy plain as the southern map, and the difficulty is water: a deep
 * crossing with two ways out, a log bridge with logs missing, and Nolans Brook, wide and
 * deep over soft sand. About 2.2 km of route on a 1 × 2 km map; the plan is
 * docs/PLAN-telegraph-north.md. Coordinates in metres: x = east, z = south (north is -z).
 */

/** An easy ford: a gentle ramp either side, firm underfoot. */
const ford = {
  shoulder: 2.5,
  batter: 0.6,
  smooth: 3,
  ruts: 0.04,
  camber: 0.2,
  pinMode: 'linear',
  pinSmooth: 3,
  surface: 'sand',
} as const;

const tracks: TrackDef[] = [
  {
    id: 'turnoff-road',
    name: 'Telegraph Track',
    points: turnoffRoad,
    width: 3.6,
    ...sand,
    // Corrugated, with swells that pitch a car taken fast.
    rough: { bumps: 0.06, swells: 0.26, potholes: 2, potholeDepth: 0.18, washouts: 1.5, washoutDepth: 0.22 },
    // The falls' trade-off, said before either fork (v2.23).
    routeHint: 'Forks to the right go to the falls: a tyre plug for both, but Nolans Brook rises meanwhile',
  },
  // Stage 2 (v2.21): the two turn-offs to the falls, both to the right before Canal Creek.
  {
    id: 'fruit-bat-track',
    name: 'Fruit Bat Falls track',
    points: fruitBatTrack,
    width: 3.2,
    ...sand,
    rough: { bumps: 0.05, swells: 0.18, potholes: 1, potholeDepth: 0.12 },
    routeHint: 'Optional: Fruit Bat Falls, day use only. Stop above the pool, then back the way you came',
  },
  {
    id: 'eliot-track',
    name: 'Eliot and Twin Falls track',
    points: eliotTrack,
    width: 3.2,
    ...sand,
    rough: { bumps: 0.05, swells: 0.14, potholes: 1, potholeDepth: 0.12 },
    routeHint: 'Optional: Eliot and Twin Falls. Stop at the camping area, then back to the track',
  },
  {
    id: 'canal-creek',
    name: 'Canal Creek',
    points: canalCreek,
    width: 3.2,
    ...bank,
    camber: 0,
    // The winding exit leans the car towards the creek on its first bend.
    cant: [
      [canalFarEdge + 9, 0],
      [canalFarEdge + 14, 7],
      [canalFarEdge + 22, 7],
      [canalFarEdge + 27, 0],
    ],
    // Worn wheel lines down the ramp to the water, and out of it up the winding exit: the way
    // that is used. The old exit has none (v2.25).
    wheelMarks: [
      [0, canalFarEdge - 6],
      [canalFarEdge - 1, 1e9],
    ],
    // How to read it, not where to steer (v2.25): the ground and the two signs say the rest.
    routeHint: 'Read the water: pale and broken is the shelf, dark is deep. Wheel lines show the way out',
  },
  {
    id: 'canal-old-exit',
    name: 'Canal Creek old exit',
    points: canalOldExit,
    width: 3.2,
    ...bank,
    smooth: 1,
    pinSmooth: 1,
    erosion: canalGullies,
    routeHint: 'The old exit: washed out. Gullies across it will hold a wheel',
  },
  { id: 'canal-sam', name: 'Telegraph Track', points: canalToSam, width: 3.4, ...sand },
  { id: 'sam-crossing', name: 'Sam Creek', points: samCrossing, width: 3.6, ...ford },
  { id: 'sam-mistake', name: 'Telegraph Track', points: samToMistake, width: 3.4, ...sand },
  {
    id: 'mistake-creek',
    name: 'Mistake Creek',
    points: mistakeCreek,
    width: 3.2,
    ...bank,
    smooth: 1,
    pinSmooth: 1,
    camber: 0,
    // The way in twists the car: leaning one way at the lip, the other below it.
    cant: [
      [mistakeLip - 1.5, 0],
      [mistakeLip + 1.5, 7],
      [mistakeLip + 4.5, -8],
      [mistakeLip + 7.5, 0],
    ],
    erosion: [mistakeRut, mistakeWashout],
    stones: [
      // A ledge of rock half-way down, its riser on the creek side.
      descendingLedge(mistakeLip + 3.6, 0.35),
      boulder(mistakeLip - 0.5, -2.9, 0.8, 1.4),
      boulder(mistakeLip + 6.5, 3, 0.9, 1.5),
    ],
    routeHint: 'Low range, crawl. Keep left of the washed-out hole; one ledge half-way down',
  },
  { id: 'mistake-cannibal', name: 'Telegraph Track', points: mistakeToCannibal, width: 3.4, ...sand },
  { id: 'cannibal-crossing', name: 'Cannibal Creek', points: cannibalCrossing, width: 3.6, ...ford },
  { id: 'cannibal-cypress', name: 'Telegraph Track', points: cannibalToCypress, width: 3.4, ...sand },
  {
    id: 'cypress-bridge',
    name: 'Cypress Creek bridge',
    points: cypressBridge,
    width: 4,
    shoulder: 1.5,
    batter: 1.6,
    smooth: 3,
    ruts: 0,
    camber: 0,
    pinMode: 'linear',
    pinSmooth: 2,
    surface: 'sand',
    bridges: [cypressDeck],
    routeHint: 'Line up before the bridge. Logs are missing: right, then left, then down the middle',
  },
  {
    id: 'long-drive',
    name: 'The long drive',
    points: longDrive,
    width: 3.4,
    ...sand,
    // Whoops in soft sand.
    rough: { bumps: 0.1, swells: 0.34, potholes: 0.5, potholeDepth: 0.15 },
    // Who went in and who went round (v2.33): deep, cut-up ruts run on into the bog, and a
    // fainter set of wheel lines swings round it on the firm side, where the winch rocks are.
    wheelMarks: [
      {
        from: LONG_DRIVE_BOG - 40,
        to: LONG_DRIVE_BOG + 14,
        strength: 1.3,
        cutUp: 0.22,
        offset: [
          [LONG_DRIVE_BOG - 40, 0],
          [LONG_DRIVE_BOG - 14, 0.8],
        ],
      },
      {
        from: LONG_DRIVE_BOG - 36,
        to: LONG_DRIVE_BOG + 36,
        strength: 0.45,
        // Out beside the bog and back in by the winch rocks, which stand 17 m either side of it.
        offset: [
          [LONG_DRIVE_BOG - 30, 0],
          [LONG_DRIVE_BOG - 10, LONG_DRIVE_BOG_ROUND],
          [LONG_DRIVE_BOG + 10, LONG_DRIVE_BOG_ROUND],
          [LONG_DRIVE_BOG + 30, 0],
        ],
      },
    ],
    // What the ground says, not where to steer (v2.33).
    routeHint:
      'Soft sand: 18 psi. Dark, cut-up ground is soft: see which wheel lines go in and which go round. A rock to winch to at each end',
  },
  {
    id: 'nolans-brook',
    name: 'Nolans Brook',
    points: nolansBrook,
    width: 3.4,
    shoulder: 3,
    batter: 0.6,
    smooth: 5,
    ruts: 0.03,
    camber: 0.2,
    pinMode: 'follow',
    surface: 'sand',
    // Worn wheel lines down to the water and, on the far bank, up from where others came out
    // of it (v2.32). Under water there are none.
    wheelMarks: [[0, 1e9]],
    // How to read it, not where to steer (v2.32).
    routeHint:
      'Read the water: pale and broken is the shoal, dark is deep. Far-bank wheel lines show the way out. Crawl',
  },
];

const at = (points: readonly Waypoint[], s: number, lateral: number) => {
  const p = sideOf(points, s, lateral);
  return [Math.round(p.x * 10) / 10, Math.round(p.z * 10) / 10] as const;
};

const pois: PoiDef[] = [
  {
    id: 'bamaga-turnoff',
    name: 'Bamaga Road turn-off',
    kind: 'campsite',
    x: 20,
    z: 955,
    radius: 26,
    reset: { x: 20, z: 948, headingDeg: 0 },
    note: 'Where the northern Telegraph Track leaves the road',
  },
  {
    id: 'fruit-bat-falls',
    name: 'Fruit Bat Falls',
    kind: 'landmark',
    x: FRUIT_BAT_STOP[0],
    z: FRUIT_BAT_STOP[1],
    radius: 16,
    note: 'A wide pool under a cascade: day use only',
  },
  {
    id: 'eliot-twin-falls',
    name: 'Eliot and Twin Falls',
    kind: 'landmark',
    x: ELIOT_STOP[0],
    z: ELIOT_STOP[1],
    radius: 16,
    note: 'Falls, swimming holes and camping, just before Canal Creek',
  },
  {
    id: 'canal-creek',
    name: 'Canal Creek',
    kind: 'feature',
    x: 0,
    z: 630,
    radius: 22,
    note: 'Deep, clear water: the winding exit is to the left',
  },
  {
    id: 'sam-creek',
    name: 'Sam Creek',
    kind: 'feature',
    x: 2,
    z: 346,
    radius: 16,
    note: 'An easy crossing, swimming holes downstream',
  },
  {
    id: 'mistake-creek',
    name: 'Mistake Creek',
    kind: 'feature',
    x: 0,
    z: 120,
    radius: 16,
    note: 'A steep, eroded way in',
  },
  {
    id: 'cannibal-camp',
    name: 'Cannibal Creek camp',
    kind: 'campsite',
    x: 24,
    z: -180,
    radius: 20,
    reset: { x: 12, z: -178, headingDeg: 270 },
    note: 'The only camp on the track',
  },
  {
    id: 'cypress-creek',
    name: 'Cypress Creek',
    kind: 'feature',
    x: -6,
    z: -394,
    radius: 14,
    note: 'The old log bridge',
  },
  {
    id: 'long-drive',
    name: 'The long drive',
    kind: 'feature',
    x: 6,
    z: -500,
    radius: 22,
    // 218 m along the drive: past both places the dead tree can come down (50-205 m) and 22 m
    // short of the bog's soft ground (240-260 m), facing it (v2.44; the jump used to set the car
    // down at the start, before the tree).
    reset: (() => {
      const p = sideOf(longDrive, 218);
      return {
        x: Math.round(p.x * 10) / 10,
        z: Math.round(p.z * 10) / 10,
        headingDeg: Math.round(p.headingDeg),
      };
    })(),
    note: 'Soft sand, whoops and a bog',
  },
  {
    id: 'nolans-brook',
    name: 'Nolans Brook',
    kind: 'feature',
    x: 0,
    z: -834,
    radius: 16,
    note: 'Wide and deep: read the water for the shoal',
  },
  {
    id: 'nolans-camp',
    name: 'Nolans Brook camp',
    kind: 'campsite',
    x: 10,
    z: -946,
    radius: 18,
    reset: { x: 10, z: -946, headingDeg: 90 },
    note: 'On the north bank: the end of the track',
  },
];

const props: PropDef[] = [
  { kind: 'signpost', x: 27, z: 940, headingDeg: 180, text: 'Old Telegraph Track north — 4WD only' },
  { kind: 'fireRing', x: 32, z: 962, headingDeg: 0 },
  { kind: 'logSeat', x: 37, z: 963, headingDeg: 0 },
  { kind: 'signpost', x: 5, z: 642, headingDeg: 180, text: 'Canal Creek — between the rocks, exit left' },
  // On the far bank straight across the shelf: something to aim at from the water's edge.
  {
    kind: 'signpost',
    x: CANAL_AIM_SIGN[0],
    z: CANAL_AIM_SIGN[1],
    headingDeg: 180,
    text: 'Aim here — then exit left',
  },
  // Stage 2 (v2.21): the falls.
  { kind: 'signpost', x: 19.5, z: 894, headingDeg: 180, text: 'Fruit Bat Falls — day use only' },
  { kind: 'signpost', x: 214, z: 900, headingDeg: 270, text: 'Fruit Bat Falls' },
  { kind: 'logSeat', x: 224, z: 902, headingDeg: 90 },
  { kind: 'signpost', x: 5, z: 678, headingDeg: 180, text: 'Eliot and Twin Falls' },
  { kind: 'fireRing', x: 170, z: 656, headingDeg: 0 },
  { kind: 'logSeat', x: 174, z: 657, headingDeg: 0 },
  { kind: 'logSeat', x: 168, z: 660, headingDeg: 90 },
  { kind: 'signpost', x: 7, z: 356, headingDeg: 180, text: 'Sam Creek' },
  { kind: 'signpost', x: 5, z: 126, headingDeg: 180, text: 'Mistake Creek' },
  { kind: 'signpost', x: 12, z: -166, headingDeg: 180, text: 'Cannibal Creek camp' },
  { kind: 'fireRing', x: 27, z: -186, headingDeg: 0 },
  { kind: 'logSeat', x: 32, z: -187, headingDeg: 0 },
  { kind: 'signpost', x: -11, z: -390, headingDeg: 150, text: 'Cypress Creek — log bridge' },
  {
    kind: 'signpost',
    x: 5,
    z: -826,
    headingDeg: 180,
    text: 'Nolans Brook — deep crossing',
  },
  { kind: 'fireRing', x: 16, z: -951, headingDeg: 0 },
  { kind: 'logSeat', x: 21, z: -950, headingDeg: 0 },
];

/** The surviving telegraph poles, as on the southern map: a straight line the track wanders beside. */
const telegraphPoles = survivingPoles(tracks, northCreeks, [-24, 900, 28, -940]);

/** Open woodland, with the gallery forest kept along each creek. */
const woodland = woodlandGrid(northCreeks);

export const telegraphNorthMap: MapDef = {
  id: 'telegraphNorth',
  name: 'The Telegraph Track North',
  seed: 19870901,
  width: 1024,
  length: 2048,
  wall: [500, 1012],
  floor: [
    [-1024, PLAIN],
    [1024, PLAIN],
  ],
  floorAlong: 'z',
  noise: {
    macroAmplitude: 1.1,
    macroScale: 420,
    midAmplitude: 0.45,
    midScale: 120,
    detailAmplitude: 0.06,
    detailScale: 6,
    creekCalm: 30,
  },
  border: {
    width: 70,
    height: 10,
    forested: true,
    gaps: [
      { x: 20, z: 1024, radius: 90 },
      { x: 0, z: -1024, radius: 90 },
      ...northCreeks.flatMap((c) => {
        const a = c.points[0];
        const b = c.points[c.points.length - 1];
        return [
          { x: a.x, z: a.z, radius: 60 },
          { x: b.x, z: b.z, radius: 60 },
        ];
      }),
    ],
  },
  horizon: {
    base: 38,
    relief: 4,
    hills: [],
    ridges: [],
    valleys: [],
    woodland: [{ x: 0, z: 0, radius: 6000 }],
  },
  scarps: [],
  hills: [],
  ridges: [],
  flats: [
    { id: 'bamaga-turnoff', x: 20, z: 958, radius: 26, blend: 18, height: PLAIN },
    { id: 'cannibal-camp', x: 24, z: -182, radius: 14, blend: 10, height: PLAIN },
    { id: 'nolans-camp', x: 12, z: -948, radius: 16, blend: 12, height: PLAIN },
  ],
  creeks: northCreeks,
  tracks,
  patches: [],
  bogs: [longDriveBog],
  gullies: [],
  finds: [],
  pois,
  props: [...props, ...telegraphPoles],
  boulders: [
    // Marked rocks to winch to: above each exit at Canal Creek, above Mistake Creek's way
    // in (to be lowered down it, or pulled back up) and on Nolans Brook's north bank.
    // Two rocks at Canal Creek's near edge, one either side of the shelf: drive in between them.
    ...CANAL_MARKERS.map(([x, z]) => ({ x, z, radius: 0.55, sink: 0.25 })),
    anchor(...at(canalCreek, canalFarEdge + 38, -2.6)),
    anchor(...at(canalOldExit, 22, 2.6)),
    anchor(...at(mistakeCreek, mistakeLip - 5, 2.6)),
    anchor(...at(nolansBrook, 88, 2.6)),
    anchor(...at(nolansBrook, 90, -2.4)),
    // A rock before the bog and one past it, on the firm side (v2.20).
    // Named in the winch chooser (v2.24): the one before the bog for a car going north, and
    // the one past it.
    ...LONG_DRIVE_BOG_ANCHORS.map((s, k) => ({
      ...anchor(...at(longDrive, s, LONG_DRIVE_BOG_ANCHOR_SIDE)),
      label: k === 0 ? 'Approach boulder' : 'Exit boulder',
    })),
    // The rock on Nolans Brook's near bank that the line across starts from (v2.20).
    { x: NOLANS_MARKER[0], z: NOLANS_MARKER[1], radius: NOLANS_MARKER_RADIUS, sink: 0.3 },
  ],
  tors: [],
  fallenTrees: [],
  vegetation: {
    flora: 'tropical',
    woodland,
    maxTreeDensity: 0.28,
    rainforestScale: 3,
    ashBelow: 0,
    snowGumAbove: 1000,
    patchScale: 160,
    trackClearance: 3,
    boulderDensity: 0.001,
    termiteMounds: 7,
    clearings: [
      { x: 20, z: 958, radius: 44 },
      { x: FRUIT_BAT_STOP[0], z: FRUIT_BAT_STOP[1], radius: 16 },
      { x: ELIOT_STOP[0] + 4, z: ELIOT_STOP[1] + 4, radius: 20 },
      { x: 24, z: -182, radius: 30 },
      { x: 10, z: -946, radius: 34 },
    ],
  },
  palette: {
    dirtTrack: '#B4AC9C',
    dirtDark: '#8A8273',
    grassDry: '#B9A96E',
    grassSage: '#8C9A6B',
    sand: '#E4DAC2',
    mud: '#6E6455',
    // Clear water over pale sand, dark where it is deep: the shoal at Nolans shows paler.
    waterShallow: '#8DB0A2',
    waterDeep: '#183A3E',
  },
  clayBanks: true,
  muddyEdges: true,
  spawnCampsite: 'bamaga-turnoff',
};

/** Heights the obstacle tests check against. */
export const telegraphNorthLevels = { plain: PLAIN, ...northLevels };
