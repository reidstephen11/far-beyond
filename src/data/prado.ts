import type { VehicleTuning } from './vehicle';
import type { CabinLayout } from './vehicles';

/**
 * A 2008 Toyota LandCruiser Prado 120 Series with the 3.0 D-4D turbo-diesel, set up for touring: steel
 * bull bar and winch, snorkel, roof rack and awning, a small lift and 265/70R17 all-terrain tyres.
 * https://www.carsales.com.au/research/toyota/landcruiser-prado/2008/gxl/f3007eab-0a0e-4f63-be34-f3a0b1aee6a0/
 * (127 kW at 3400, 410 Nm from 1600 to 2800, 180 L, 2,790 mm wheelbase, 1,575 mm tracks)
 * https://gearboxlist.com/toyota/a750f/ (3.520, 2.042, 1.400, 1.000, 0.716, reverse 3.224)
 * The final drive, low range, loaded weight, centre of mass, converter and spring rates are game
 * estimates. So is the automatic: the photographs of the car don't show its gearbox.
 */
const R = (17 * 0.0254) / 2 + 0.265 * 0.7;
// The wider wheels sit a little further out than the factory's 0.7875.
const TRACK = 0.8;
const HALF_BASE = 1.395;
const MOUNT_Y = 0.32;

export const pradoTuning: VehicleTuning = {
  id: 'prado',
  name: 'LandCruiser Prado',
  transfer: 'fullTime',
  // About 2.18 t empty; with two aboard, both tanks full, the bar, winch, rack and awning.
  mass: 2640,
  com: { x: 0, y: 0.27, z: -0.05 },
  inertia: { x: 5150, y: 5450, z: 1330 },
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
  maxSuspensionForce: 78000,
  bodyBoxes: [
    // Chassis rails, which step in between the front wheels, and the gearbox with its transfer case.
    ...[-1, 1].map((side) => ({ cx: side * 0.42, cy: 0.02, cz: 0.75, hx: 0.04, hy: 0.075, hz: 1.45 })),
    ...[-1, 1].map((side) => ({ cx: side * 0.36, cy: 0.03, cz: -1.35, hx: 0.04, hy: 0.075, hz: 0.7 })),
    { cx: 0, cy: -0.03, cz: -0.3, hx: 0.2, hy: 0.09, hz: 0.52 },
    // Engine bay, and the bonnet and guards over the front wheels.
    { cx: 0, cy: 0.32, cz: -1.42, hx: 0.36, hy: 0.24, hz: 0.5 },
    { cx: 0, cy: 0.62, cz: -1.34, hx: 0.88, hy: 0.15, hz: 0.5 },
    // Doors, the load area over the back wheels, and the tail.
    { cx: 0, cy: 0.44, cz: 0.05, hx: 0.9, hy: 0.37, hz: 0.86 },
    { cx: 0, cy: 0.67, cz: 1.42, hx: 0.89, hy: 0.16, hz: 0.52 },
    { cx: 0, cy: 0.4, cz: 2.09, hx: 0.86, hy: 0.4, hz: 0.17 },
    // The cabin above the belt, and the rack with its awning.
    { cx: 0, cy: 1.1, cz: 0.75, hx: 0.74, hy: 0.28, hz: 1.2 },
    { cx: -0.05, cy: 1.49, cz: 0.9, hx: 0.76, hy: 0.06, hz: 1.02 },
    // Steel bar in front, plastic bumper behind, and the spare on the back door.
    { cx: 0, cy: 0.27, cz: -2.2, hx: 0.88, hy: 0.13, hz: 0.13 },
    { cx: 0, cy: 0.18, cz: 2.35, hx: 0.86, hy: 0.12, hz: 0.09 },
    { cx: 0.135, cy: 0.638, cz: 2.53, hx: R, hy: R, hz: 0.12 },
  ],
  bumpRadius: 0.22,
  bodyFriction: 0.44,
  wheelImpactSpeed: 1.2,
  bodyKnockImpulse: 170,

  engine: {
    // 1KD-FTV: 3.0 L common-rail four with a variable turbo.
    idleRpm: 720,
    crankSeconds: 0.9,
    crankRpm: 190,
    redlineRpm: 4300,
    torqueCurve: [
      [600, 165],
      [1000, 252],
      [1300, 345],
      [1600, 410],
      [2800, 410],
      [3100, 386],
      [3400, 357],
      [3800, 304],
      [4200, 232],
      [4500, 118],
      [4750, 32],
    ],
    airflow: 1450000,
    topEnd: { fromRpm: 2800, air: 0 },
    idleAir: 0.012,
    throttleCurve: 1.3,
    idleGovernor: 0.18,
    idleDroop: 60,
    friction: { base: 20, perRpm: 0.0125, pumpingPerRpm: 0.006 },
    inertia: 0.33,
    engineBrake: 120,
    // An 87 L main tank and a 93 L second one.
    fuel: { tankLitres: 180, idleLitresPerHour: 0.75, efficiency: 0.39, energyMJPerLitre: 38.6 },
  },
  converter: { capacity: 74, stallRatio: 1.75, couplingPoint: 0.85 },
  gearbox: {
    kind: 'automatic',
    ratios: [3.52, 2.042, 1.4, 1, 0.716],
    reverse: 3.224,
    finalDrive: 3.909,
    efficiency: 0.87,
    upshiftRpm: { light: 1800, full: 3850 },
    downshiftRpm: { light: 1000, full: 1950 },
    shiftTime: 0.28,
  },
  ranges: {
    high: { ratio: 1, topSpeedKmh: 130, reverseTopKmh: 20 },
    low: { ratio: 2.566, topSpeedKmh: 38, reverseTopKmh: 10 },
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
  antiRoll: { front: 9800, rear: 5800 },
  longitudinalGrip: 1,
  // Discs all round.
  brakeForce: 22300,
  brakeFrontBias: 0.62,
  handbrakeForce: 8600,
  handbrakeSideGrip: 0.45,
  holdBrakeForce: 22300,
  hillStartHold: 1.2,
  dragArea: 1.75,
  steering: {
    maxAngleDeg: 33,
    minAngleDeg: 7,
    minAngleSpeed: 26,
    keyboardRiseRate: 2.4,
    keyboardReturnRate: 3.8,
    padRate: 7,
  },
  // The snorkel's head, beside the top of the windscreen on the right.
  intakeHeight: 1.352 + 0.12 + R,
  intake: { x: 0.75, y: 1.352, z: -0.34 },
  winchMount: { x: 0, y: 0.175, z: -2.41 },
  towPoint: { x: 0, y: -0.08, z: 2.63 },
  hitch: { x: 0, y: 0.01, z: 2.63 },
};

/** Right-hand drive, with two round dials under a hooded cluster and the selector beside the seat. */
export const pradoCabin: CabinLayout = {
  eye: { x: 0.38, y: 1.13, z: 0.03 },
  pitch: -0.14,
  dialY: 0.793,
  dialZ: -0.585,
  dials: {
    speed: { x: 0.45, radius: 0.058, max: 180, major: 20, minor: 10 },
    rpm: { x: 0.31, radius: 0.058, max: 6000, major: 1000, minor: 500 },
    oil: { x: 0.544, radius: 0.031, max: 1, major: 0.5, minor: 0.25 },
  },
  lamps: { xs: [0.29, 0.32, 0.35, 0.38, 0.41, 0.44, 0.47], y: 0.722, z: -0.583 },
  handbrake: {
    kind: 'lever',
    base: { x: 0.11, y: 0.36, z: 0.18 },
    tip: { x: 0.11, y: 0.42, z: -0.03 },
    travel: 0.5,
  },
  steeringWheel: {
    centre: { x: 0.38, y: 0.8, z: -0.33 },
    columnBase: { x: 0.38, y: 0.62, z: -0.62 },
    radius: 0.19,
    ratio: 17,
    spokes: 4,
  },
};
