import type { VehicleTuning } from './vehicle';
import type { CabinLayout } from './vehicles';

/**
 * A 1972 Ford Bronco wagon: the 302 V8, three-speed column shift and Dana 20 transfer case, kept
 * close to stock with a 3.5-inch suspension lift and 31 x 10.50 tyres on 15 x 8 wheels.
 * 92 in wheelbase; the 57.4 in track gives way to 56.9 in, so the wider tyres stay inside the
 * uncut rear guards.
 * https://www.wikipedia.com/wiki/Ford_Bronco
 * https://wildhorses4x4.com/early-bronco-manual-transmissions (3.41, 1.86, 1.00)
 * https://www.wildhorses4x4.com/early-bronco-dana-20-transfer-case (2.46 low range)
 * https://wildhorses4x4.com/early-bronco-stock-style-tanks (13 and 8 US gal tanks)
 * The loaded weight, centre of mass, torque curve and spring rates are game estimates.
 */
const R = (31 * 0.0254) / 2;
const TRACK = 0.722;
const HALF_BASE = 1.1685;
const MOUNT_Y = 0.32;

export const broncoTuning: VehicleTuning = {
  id: 'bronco',
  name: 'Ford Bronco',
  transfer: 'partTime',
  // About 1.6 t empty; with two aboard, both tanks full, a winch, the spare and the boards.
  mass: 1840,
  com: { x: 0, y: 0.225, z: -0.06 },
  inertia: { x: 2650, y: 2960, z: 870 },
  wheelRadius: R,
  wheelWidth: 0.267,
  wheels: [-HALF_BASE, HALF_BASE].flatMap((z) =>
    [-TRACK, TRACK].map((x) => ({ x, y: MOUNT_Y, z, front: z < 0 })),
  ),
  // 0.12 m of sag and 0.13 m of bump travel above it.
  suspensionRestLength: 0.563,
  suspensionTravel: 0.255,
  springStiffness: 20,
  damperCompression: 1.7,
  damperRelaxation: 2.5,
  maxSuspensionForce: 61000,
  bodyBoxes: [
    // Chassis rails and the gearbox with its transfer case.
    ...[-1, 1].map((side) => ({ cx: side * 0.3, cy: 0.02, cz: 0.05, hx: 0.04, hy: 0.08, hz: 1.83 })),
    { cx: 0, cy: -0.05, cz: -0.12, hx: 0.17, hy: 0.09, hz: 0.38 },
    // Engine bay, the nose, and the guards over the front wheels.
    { cx: 0, cy: 0.33, cz: -1.16, hx: 0.38, hy: 0.27, hz: 0.6 },
    { cx: 0, cy: 0.44, cz: -1.69, hx: 0.83, hy: 0.21, hz: 0.1 },
    { cx: 0, cy: 0.61, cz: -1.12, hx: 0.85, hy: 0.14, hz: 0.6 },
    // Doors, the load floor between the rear wheels, the panels over them and the tail.
    { cx: 0, cy: 0.4, cz: 0.05, hx: 0.86, hy: 0.34, hz: 0.6 },
    { cx: 0, cy: 0.3, cz: 1.2, hx: 0.42, hy: 0.16, hz: 0.55 },
    { cx: 0, cy: 0.61, cz: 1.29, hx: 0.86, hy: 0.15, hz: 0.68 },
    { cx: 0, cy: 0.38, cz: 1.8, hx: 0.85, hy: 0.22, hz: 0.17 },
    { cx: 0, cy: 1.08, cz: 0.8, hx: 0.77, hy: 0.32, hz: 1.06 },
    // Factory bumpers, and the fairlead in the middle of the front one.
    { cx: 0, cy: 0.224, cz: -1.85, hx: 0.86, hy: 0.075, hz: 0.06 },
    { cx: 0, cy: 0.222, cz: -1.93, hx: 0.12, hy: 0.045, hz: 0.03 },
    { cx: 0, cy: 0.148, cz: 2.01, hx: 0.86, hy: 0.053, hz: 0.05 },
  ],
  bumpRadius: 0.22,
  bodyFriction: 0.43,
  wheelImpactSpeed: 1.2,
  bodyKnockImpulse: 145,

  engine: {
    // The 302 on a two-barrel carburettor: strong from idle and finished by 4500.
    idleRpm: 650,
    crankSeconds: 0.9,
    crankRpm: 185,
    redlineRpm: 4800,
    torqueCurve: [
      [550, 190],
      [1000, 268],
      [1500, 302],
      [2000, 317],
      [2500, 316],
      [3000, 304],
      [3500, 284],
      [4000, 258],
      [4400, 228],
      [4800, 182],
      [5100, 96],
      [5400, 30],
    ],
    airflow: 1200000,
    topEnd: { fromRpm: 3000, air: 0.06 },
    idleAir: 0.036,
    throttleCurve: 1.5,
    idleGovernor: 0.09,
    idleDroop: 120,
    friction: { base: 16, perRpm: 0.01, pumpingPerRpm: 0.017 },
    inertia: 0.33,
    engineBrake: 128,
    fuel: { tankLitres: 79, idleLitresPerHour: 1.45, efficiency: 0.235, energyMJPerLitre: 34.2 },
  },
  // Automatic mode's coupling: the game changes gear itself and this stands in for the clutch.
  converter: { capacity: 108, stallRatio: 1.22, couplingPoint: 0.8 },
  gearbox: {
    kind: 'manual',
    ratios: [3.41, 1.86, 1],
    reverse: 3.51,
    // The optional 4.11 axles, which suit the taller tyres.
    finalDrive: 4.11,
    efficiency: 0.86,
    upshiftRpm: { light: 2100, full: 4300 },
    downshiftRpm: { light: 1000, full: 1900 },
    shiftTime: 0.48,
  },
  ranges: {
    high: { ratio: 1, topSpeedKmh: 130, reverseTopKmh: 18 },
    low: { ratio: 2.46, topSpeedKmh: 34, reverseTopKmh: 10 },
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
    antiRollScale: 0.19,
    damperCompression: 2,
    damperRelaxation: 2.9,
  },
  lateralGrip: 0.9,
  rollTorqueScale: 1,
  // Coils and radius arms in front, leaves behind.
  antiRoll: { front: 6900, rear: 4600 },
  longitudinalGrip: 0.95,
  // Drums all round.
  brakeForce: 15000,
  brakeFrontBias: 0.61,
  handbrakeForce: 6000,
  handbrakeSideGrip: 0.45,
  holdBrakeForce: 15400,
  hillStartHold: 1.2,
  dragArea: 1.75,
  steering: {
    maxAngleDeg: 32,
    minAngleDeg: 7.6,
    minAngleSpeed: 27,
    keyboardRiseRate: 2.4,
    keyboardReturnRate: 3.9,
    padRate: 7,
  },
  // The round air cleaner on top of the V8.
  intakeHeight: 0.62 + 0.12 + R,
  intake: { x: 0, y: 0.62, z: -1.1 },
  winchMount: { x: 0, y: 0.222, z: -1.94 },
  towPoint: { x: 0, y: -0.03, z: 2.13 },
  hitch: { x: 0, y: 0.06, z: 2.13 },
};

/** Left-hand drive, sitting upright behind the painted steel dash with its big round speedometer. */
export const broncoCabin: CabinLayout = {
  eye: { x: -0.39, y: 1.06, z: 0.17 },
  pitch: -0.15,
  dialY: 0.752,
  dialZ: -0.3,
  dials: {
    speed: { x: -0.468, radius: 0.064, max: 160, major: 20, minor: 10 },
    rpm: { x: -0.314, radius: 0.064, max: 6000, major: 1000, minor: 500 },
    oil: { x: -0.204, radius: 0.03, max: 1, major: 0.5, minor: 0.25 },
  },
  lamps: { xs: [-0.51, -0.47, -0.43, -0.39, -0.35, -0.31, -0.27], y: 0.667, z: -0.298 },
  // A pull handle under the dash, left of the column.
  handbrake: {
    kind: 'pull',
    base: { x: -0.62, y: 0.6, z: -0.36 },
    tip: { x: -0.62, y: 0.59, z: -0.24 },
    travel: 0.09,
  },
  steeringWheel: {
    centre: { x: -0.39, y: 0.757, z: -0.075 },
    columnBase: { x: -0.39, y: 0.575, z: -0.335 },
    radius: 0.195,
    // No power steering: about two turns to full lock.
    ratio: 21,
    spokes: 2,
  },
};
