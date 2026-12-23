import type { VehicleTuning } from './vehicle';
import type { CabinLayout } from './vehicles';

/**
 * A 1977 Ford F-150 4x4 with the short bed: the 351M V8, a four-speed manual with a very low first
 * gear and a part-time transfer case. Close to stock, with a 2.5-inch suspension lift and
 * 31 x 10.50 tyres on 15 x 8 steel wheels. 117 in wheelbase.
 * 351M, four-speed and part-time case in one truck: https://classiccars.com/listings/view/1258344/1978-ford-f150-for-sale-in-holland-michigan-49423
 * https://www.f150hub.com/trans/np435.html (6.69, 3.34, 1.79, 1.00, reverse 8.26)
 * https://www.f150hub.com/drivetrain/np205.html (the transfer case)
 * https://www.auto-data.net/en/ford-f-series-f-150-vi-regular-cab-5.8-351-v8-163hp-39982 (163 hp, 73 L)
 * The track, loaded weight, centre of mass, torque curve and spring rates are game estimates.
 */
const R = (31 * 0.0254) / 2;
const TRACK = 0.82;
const HALF_BASE = 1.486;
const MOUNT_Y = 0.32;

export const f150Tuning: VehicleTuning = {
  id: 'f150',
  name: 'Ford F-150',
  transfer: 'partTime',
  // About 1.95 t empty; with two aboard, a full tank, a winch, the spare and the boards.
  mass: 2240,
  // The V8 and cab sit well forward of an almost empty tray.
  com: { x: 0, y: 0.235, z: -0.19 },
  inertia: { x: 4550, y: 4950, z: 1130 },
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
  maxSuspensionForce: 70000,
  bodyBoxes: [
    // Chassis rails, which step in between the front wheels, and the gearbox with its transfer case.
    ...[-1, 1].map((side) => ({ cx: side * 0.4, cy: 0.02, cz: 0.88, hx: 0.04, hy: 0.08, hz: 1.7 })),
    ...[-1, 1].map((side) => ({ cx: side * 0.34, cy: 0.02, cz: -1.45, hx: 0.04, hy: 0.08, hz: 0.65 })),
    { cx: 0, cy: -0.05, cz: -0.35, hx: 0.19, hy: 0.09, hz: 0.5 },
    // Engine bay, the nose, and the bonnet and guards over the front wheels.
    { cx: 0, cy: 0.33, cz: -1.5, hx: 0.36, hy: 0.27, hz: 0.6 },
    { cx: 0, cy: 0.49, cz: -2.06, hx: 0.92, hy: 0.19, hz: 0.12 },
    { cx: 0, cy: 0.67, cz: -1.46, hx: 0.97, hy: 0.16, hz: 0.7 },
    // Doors and the cab above them.
    { cx: 0, cy: 0.48, cz: -0.13, hx: 0.98, hy: 0.4, hz: 0.61 },
    { cx: 0, cy: 1.13, cz: -0.11, hx: 0.77, hy: 0.3, hz: 0.52 },
    // The tray: its floor between the back wheels, its sides over them, and its ends.
    { cx: 0, cy: 0.4, cz: 1.55, hx: 0.6, hy: 0.09, hz: 1.05 },
    { cx: 0, cy: 0.66, cz: 1.55, hx: 0.97, hy: 0.19, hz: 1.05 },
    { cx: 0, cy: 0.32, cz: 0.76, hx: 0.97, hy: 0.23, hz: 0.24 },
    { cx: 0, cy: 0.32, cz: 2.3, hx: 0.95, hy: 0.21, hz: 0.29 },
    // Factory bumpers, and the fairlead in the middle of the front one.
    { cx: 0, cy: 0.205, cz: -2.2, hx: 0.95, hy: 0.095, hz: 0.06 },
    { cx: 0, cy: 0.205, cz: -2.29, hx: 0.12, hy: 0.045, hz: 0.03 },
    { cx: 0, cy: 0.16, cz: 2.68, hx: 0.94, hy: 0.075, hz: 0.06 },
  ],
  bumpRadius: 0.22,
  bodyFriction: 0.44,
  wheelImpactSpeed: 1.2,
  bodyKnockImpulse: 170,

  engine: {
    // The 351M on a two-barrel carburettor: 163 hp, with most of its pull low down.
    idleRpm: 650,
    crankSeconds: 0.95,
    crankRpm: 180,
    redlineRpm: 4600,
    torqueCurve: [
      [550, 218],
      [1000, 312],
      [1500, 350],
      [2000, 362],
      [2500, 356],
      [3000, 340],
      [3500, 314],
      [4000, 284],
      [4300, 252],
      [4600, 196],
      [4900, 104],
      [5200, 32],
    ],
    airflow: 1380000,
    topEnd: { fromRpm: 2900, air: 0.06 },
    idleAir: 0.036,
    throttleCurve: 1.5,
    idleGovernor: 0.09,
    idleDroop: 120,
    friction: { base: 19, perRpm: 0.0115, pumpingPerRpm: 0.0195 },
    inertia: 0.38,
    engineBrake: 146,
    fuel: { tankLitres: 73, idleLitresPerHour: 1.65, efficiency: 0.235, energyMJPerLitre: 34.2 },
  },
  // Automatic mode's coupling: the game changes gear itself and this stands in for the clutch.
  converter: { capacity: 112, stallRatio: 1.22, couplingPoint: 0.8 },
  gearbox: {
    kind: 'manual',
    ratios: [6.69, 3.34, 1.79, 1],
    reverse: 8.26,
    finalDrive: 3.5,
    efficiency: 0.86,
    upshiftRpm: { light: 2050, full: 4150 },
    downshiftRpm: { light: 950, full: 1750 },
    shiftTime: 0.5,
  },
  ranges: {
    high: { ratio: 1, topSpeedKmh: 135, reverseTopKmh: 18 },
    low: { ratio: 1.96, topSpeedKmh: 45, reverseTopKmh: 10 },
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
  antiRoll: { front: 8600, rear: 5400 },
  longitudinalGrip: 0.95,
  // Discs in front, drums behind.
  brakeForce: 18800,
  brakeFrontBias: 0.63,
  handbrakeForce: 7300,
  handbrakeSideGrip: 0.45,
  holdBrakeForce: 18800,
  hillStartHold: 1.2,
  dragArea: 2.1,
  steering: {
    maxAngleDeg: 32,
    minAngleDeg: 7.2,
    minAngleSpeed: 27,
    keyboardRiseRate: 2.35,
    keyboardReturnRate: 3.8,
    padRate: 7,
  },
  // The round air cleaner on top of the V8.
  intakeHeight: 0.72 + 0.12 + R,
  intake: { x: 0, y: 0.72, z: -1.42 },
  winchMount: { x: 0, y: 0.205, z: -2.31 },
  towPoint: { x: 0, y: -0.03, z: 2.82 },
  hitch: { x: 0, y: 0.06, z: 2.82 },
};

/** Left-hand drive on a wide bench, behind Ford's flat dash with its row of square instruments. */
export const f150Cabin: CabinLayout = {
  eye: { x: -0.42, y: 1.17, z: 0.0 },
  pitch: -0.13,
  dialY: 0.845,
  dialZ: -0.565,
  dials: {
    speed: { x: -0.42, radius: 0.058, max: 160, major: 20, minor: 10 },
    rpm: { x: -0.56, radius: 0.052, max: 6000, major: 1000, minor: 500 },
    oil: { x: -0.294, radius: 0.036, max: 1, major: 0.5, minor: 0.25 },
  },
  lamps: { xs: [-0.54, -0.5, -0.46, -0.42, -0.38, -0.34, -0.3], y: 0.752, z: -0.562 },
  // A pull handle under the dash, left of the column.
  handbrake: {
    kind: 'pull',
    base: { x: -0.7, y: 0.67, z: -0.6 },
    tip: { x: -0.7, y: 0.66, z: -0.48 },
    travel: 0.09,
  },
  steeringWheel: {
    centre: { x: -0.42, y: 0.845, z: -0.31 },
    columnBase: { x: -0.42, y: 0.645, z: -0.6 },
    radius: 0.2,
    ratio: 17,
    spokes: 2,
  },
};
