import type { VehicleTuning } from './vehicle';
import type { CabinLayout } from './vehicles';

/**
 * A 2016 Ford Ranger XLT (PX MkII) dual cab with the 3.2 five-cylinder turbo-diesel, standard apart from
 * its roof bars, soft tray cover and tow bar.
 * https://www.carexpert.com.au/ford/ranger/2017-xlt-3-2l-utility-4x4-diesel-automatic-joaoo5mg20170627
 * (3,220 mm wheelbase, 1,560 mm tracks, 2,247 kg, 80 L, 265/65R17)
 * https://wwwqa.media.ford.com/content/dam/fordmedia/Europe/documents/productReleases/Ranger/FordRanger2016_TechnicalSpecifications_EU.pdf
 * (147 kW at 3000, 470 Nm from 1500 to 2750, 4.171, 2.342, 1.521, 1.143, 0.867, 0.691, reverse 3.400,
 * final drive 3.73, low range 2.48)
 * The loaded weight, centre of mass, converter and spring rates are game estimates, and so is the
 * automatic: the photographs don't show which gearbox this one has.
 */
const R = (17 * 0.0254) / 2 + 0.265 * 0.65;
const TRACK = 0.78;
const HALF_BASE = 1.61;
const MOUNT_Y = 0.32;

export const xltTuning: VehicleTuning = {
  id: 'xlt',
  name: 'Ford Ranger XLT',
  transfer: 'partTime',
  // About 2.25 t at the kerb; with two aboard and camping gear under the cover.
  mass: 2480,
  com: { x: 0, y: 0.25, z: -0.09 },
  inertia: { x: 5350, y: 5750, z: 1190 },
  wheelRadius: R,
  wheelWidth: 0.265,
  wheels: [-HALF_BASE, HALF_BASE].flatMap((z) =>
    [-TRACK, TRACK].map((x) => ({ x, y: MOUNT_Y, z, front: z < 0 })),
  ),
  // 0.12 m of sag and 0.12 m of bump travel above it.
  suspensionRestLength: 0.5626,
  suspensionTravel: 0.243,
  springStiffness: 20,
  damperCompression: 1.8,
  damperRelaxation: 2.6,
  maxSuspensionForce: 74000,
  bodyBoxes: [
    // Chassis rails, which step in between the front wheels, and the gearbox with its transfer case.
    ...[-1, 1].map((side) => ({ cx: side * 0.42, cy: 0.02, cz: 0.9, hx: 0.04, hy: 0.075, hz: 1.7 })),
    ...[-1, 1].map((side) => ({ cx: side * 0.36, cy: 0.04, cz: -1.5, hx: 0.04, hy: 0.075, hz: 0.7 })),
    { cx: 0, cy: -0.02, cz: -0.42, hx: 0.2, hy: 0.09, hz: 0.55 },
    // Engine bay, and the bonnet and guards over the front wheels.
    { cx: 0, cy: 0.32, cz: -1.62, hx: 0.36, hy: 0.24, hz: 0.55 },
    { cx: 0, cy: 0.6, cz: -1.5, hx: 0.86, hy: 0.14, hz: 0.6 },
    // Doors, the tray's sides over the back wheels, and the tray's ends.
    { cx: 0, cy: 0.41, cz: 0.08, hx: 0.89, hy: 0.4, hz: 1.0 },
    { cx: 0, cy: 0.635, cz: 1.86, hx: 0.89, hy: 0.185, hz: 0.78 },
    { cx: 0, cy: 0.36, cz: 2.42, hx: 0.87, hy: 0.24, hz: 0.24 },
    // The cabin above the belt, and the bars over it.
    { cx: 0, cy: 1.04, cz: 0.32, hx: 0.72, hy: 0.24, hz: 0.66 },
    { cx: 0, cy: 1.36, cz: 0.36, hx: 0.69, hy: 0.03, hz: 0.4 },
    // Bumpers.
    { cx: 0, cy: 0.15, cz: -2.36, hx: 0.76, hy: 0.2, hz: 0.1 },
    { cx: 0, cy: 0.13, cz: 2.75, hx: 0.85, hy: 0.11, hz: 0.07 },
  ],
  bumpRadius: 0.22,
  bodyFriction: 0.44,
  wheelImpactSpeed: 1.2,
  bodyKnockImpulse: 170,

  engine: {
    // The 3.2 L Duratorq five-cylinder with its variable turbo.
    idleRpm: 740,
    crankSeconds: 0.85,
    crankRpm: 200,
    redlineRpm: 4400,
    torqueCurve: [
      [600, 180],
      [1000, 290],
      [1250, 390],
      [1500, 470],
      [2750, 470],
      [3000, 468],
      [3400, 402],
      [3800, 330],
      [4200, 232],
      [4500, 120],
      [4800, 32],
    ],
    airflow: 1540000,
    topEnd: { fromRpm: 2900, air: 0 },
    idleAir: 0.012,
    throttleCurve: 1.3,
    idleGovernor: 0.18,
    idleDroop: 60,
    friction: { base: 21, perRpm: 0.013, pumpingPerRpm: 0.006 },
    inertia: 0.35,
    engineBrake: 125,
    fuel: { tankLitres: 80, idleLitresPerHour: 0.8, efficiency: 0.39, energyMJPerLitre: 38.6 },
  },
  converter: { capacity: 77, stallRatio: 1.75, couplingPoint: 0.85 },
  gearbox: {
    kind: 'automatic',
    ratios: [4.171, 2.342, 1.521, 1.143, 0.867, 0.691],
    reverse: 3.4,
    finalDrive: 3.73,
    efficiency: 0.87,
    upshiftRpm: { light: 1800, full: 3800 },
    downshiftRpm: { light: 1000, full: 1950 },
    shiftTime: 0.26,
  },
  ranges: {
    high: { ratio: 1, topSpeedKmh: 130, reverseTopKmh: 20 },
    low: { ratio: 2.48, topSpeedKmh: 38, reverseTopKmh: 10 },
  },
  openDiffLeak: 0.1,
  crawling: {
    diffLockMaxKmh: 5,
    frontLockSteering: 0.85,
    forwardKmh: 6,
    reverseKmh: 5,
    speedGain: 3,
    brakeGain: 1.1,
    extraDroop: 0.05,
    antiRollScale: 0.22,
    damperCompression: 2,
    damperRelaxation: 2.9,
  },
  lateralGrip: 0.92,
  rollTorqueScale: 1,
  antiRoll: { front: 9600, rear: 5000 },
  longitudinalGrip: 0.98,
  // Discs in front, drums behind.
  brakeForce: 21200,
  brakeFrontBias: 0.63,
  handbrakeForce: 8200,
  handbrakeSideGrip: 0.45,
  holdBrakeForce: 21200,
  hillStartHold: 1.2,
  dragArea: 1.65,
  steering: {
    maxAngleDeg: 33,
    minAngleDeg: 7,
    minAngleSpeed: 26,
    keyboardRiseRate: 2.4,
    keyboardReturnRate: 3.8,
    padRate: 7,
  },
  // The airbox breathes from behind the right headlamp; 800 mm is Ford's wading depth.
  intakeHeight: 0.6 + 0.12 + R,
  intake: { x: 0.62, y: 0.6, z: -2.02 },
  // The factory recovery eye under the front bumper. The game's winch pulls from it.
  winchMount: { x: 0, y: -0.075, z: -2.44 },
  towPoint: { x: 0, y: -0.05, z: 2.95 },
  hitch: { x: 0, y: 0.04, z: 2.95 },
};

/** Right-hand drive, with two round dials either side of a small screen. */
export const xltCabin: CabinLayout = {
  eye: { x: 0.38, y: 1.06, z: -0.02 },
  pitch: -0.13,
  dialY: 0.745,
  dialZ: -0.625,
  dials: {
    speed: { x: 0.466, radius: 0.056, max: 220, major: 20, minor: 10 },
    rpm: { x: 0.294, radius: 0.056, max: 6000, major: 1000, minor: 500 },
    oil: { x: 0.38, radius: 0.026, max: 1, major: 0.5, minor: 0.25 },
  },
  lamps: { xs: [0.29, 0.32, 0.35, 0.38, 0.41, 0.44, 0.47], y: 0.679, z: -0.623 },
  handbrake: {
    kind: 'lever',
    base: { x: 0.075, y: 0.415, z: 0.09 },
    tip: { x: 0.075, y: 0.54, z: -0.1 },
    travel: 0.5,
    sleeved: true,
  },
  steeringWheel: {
    centre: { x: 0.38, y: 0.745, z: -0.38 },
    columnBase: { x: 0.38, y: 0.59, z: -0.68 },
    radius: 0.188,
    ratio: 17,
    spokes: 4,
  },
};
