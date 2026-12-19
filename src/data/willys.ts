import type { VehicleTuning } from './vehicle';
import type { CabinLayout } from './vehicles';

// 1943–44 Willys MB, L-head 134.2 cu in Go Devil.
// War Department TM 9-803, 22 Feb 1944, PDF pp. 11–14, 104, 206–207.
// https://www.ibiblio.org/hyperwar/USA/ref/TM/pdfs/TM9-803.pdf
// Road weight with fuel and water, 80 in wheelbase, 49 in track, 15 US gal.
// 6.00-16 nominal dimensions (diameter estimated assuming a full-height sidewall).
// T-84J, Spicer 18 and 4.88 axles. Reverse from the period ratio in the reference
// pack (cut off in the scan). Governors use the TM limits of 65/33 and 18/9 mph.
// 600 rpm idle. 54 net hp at 4000 rpm gives 96.1 Nm. The scan's “9S” ft-lb is
// estimated at 98 (133 Nm at an estimated 2000 rpm). Other curve points and
// using rated speed as redline are estimates.
// All remaining values below are estimates: body and cabin from the six-view
// drawing and Fig 5, air cleaner and hitch offsets, mass distribution, inertia,
// spring and damper tuning, collision thresholds, grip, brakes, drag, steering,
// engine response and losses, fuel consumption, shift and game driving assists.
// Estimated travel from the two shock strokes, 8-leaf front and 9-leaf rear.
// Rear pintle 21 in above ground loaded. Estimate the air cleaner position
// from photo 50, above the TM's 21 in fording limit. Use the game's common
// 36 psi road setting (TM 35). Origin 450 mm above ground at rest.
const axle = 2.032 / 2;
const track = 1.245 / 2;
const radius = 0.355;
const springStiffness = 29;
const mph = 1.609344;
const openBody: VehicleTuning['bodyBoxes'] = [
  ...[-1, 1].map((side) => ({ cx: side * 0.37, cy: 0.008, cz: 0, hx: 0.036, hy: 0.055, hz: 1.54 })),
  // Differential housings at nominal ride height, 222 mm ground clearance.
  ...[-axle, axle].map((cz) => ({ cx: 0.146, cy: -0.115, cz, hx: 0.095, hy: 0.113, hz: 0.095 })),
  { cx: 0, cy: -0.045, cz: 0, hx: 0.29, hy: 0.062, hz: 0.33 },
  { cx: 0, cy: 0.31, cz: -0.77, hx: 0.462, hy: 0.28, hz: 0.52 },
  { cx: 0, cy: 0.412, cz: -0.956, hx: 0.72, hy: 0.024, hz: 0.34 },
  { cx: 0, cy: 0.159, cz: 0.064, hx: 0.69, hy: 0.12, hz: 0.51 },
  { cx: 0, cy: 0.43, cz: -0.274, hx: 0.595, hy: 0.15, hz: 0.096 },
  { cx: 0, cy: 0.27, cz: 1.063, hx: 0.44, hy: 0.2, hz: 0.485 },
  { cx: 0, cy: 0.52, cz: 1.05, hx: 0.705, hy: 0.074, hz: 0.51 },
  { cx: 0, cy: 0.056, cz: -1.545, hx: 0.607, hy: 0.058, hz: 0.035, panel: true },
  { cx: 0, cy: 0.085, cz: 1.607, hx: 0.69, hy: 0.065, hz: 0.067 },
  { cx: 0.247, cy: 0.516, cz: 1.668, hx: 0.31, hy: 0.31, hz: 0.085 },
  { cx: -0.329, cy: 0.515, cz: 1.671, hx: 0.174, hy: 0.22, hz: 0.091 },
];
export const willysTuning: VehicleTuning = {
  id: 'willys',
  willysStyle: 'open',
  name: 'Willys MB',
  transfer: 'partTime',
  mass: 1113,
  com: { x: 0, y: 0.134, z: -0.06 },
  inertia: { x: 1020, y: 1170, z: 328 },
  wheelRadius: radius,
  wheelWidth: 0.1524,
  wheels: [-axle, axle].flatMap((z) => [-track, track].map((x) => ({ x, y: 0.254, z, front: z < 0 }))),
  suspensionRestLength: 0.254 + 0.095 + 9.81 / (4 * springStiffness),
  suspensionTravel: 0.164,
  springStiffness,
  damperCompression: 2.1,
  damperRelaxation: 3.1,
  maxSuspensionForce: 38000,
  bodyBoxes: [
    ...openBody,
    // Split the raked frame so the open tub stays open in a rollover.
    { cx: 0, cy: 0.725, cz: -0.203, hx: 0.622, hy: 0.145, hz: 0.055 },
    { cx: 0, cy: 1.005, cz: -0.115, hx: 0.622, hy: 0.14, hz: 0.055 },
  ],
  bumpRadius: 0.145,
  bodyFriction: 0.42,
  wheelImpactSpeed: 1.1,
  bodyKnockImpulse: 94,
  engine: {
    idleRpm: 600,
    crankSeconds: 1.1,
    crankRpm: 165,
    redlineRpm: 4000,
    torqueCurve: [
      [450, 65],
      [600, 85],
      [1000, 109],
      [1500, 126],
      [2000, 133],
      [2500, 130],
      [3000, 122],
      [3500, 109],
      [4000, 96.1],
      [4200, 17],
    ],
    airflow: 550000,
    idleAir: 0.023,
    throttleCurve: 1.45,
    idleGovernor: 0.12,
    idleDroop: 52,
    friction: { base: 9, perRpm: 0.006, pumpingPerRpm: 0.012 },
    inertia: 0.24,
    engineBrake: 74,
    fuel: { tankLitres: 56.78, idleLitresPerHour: 0.76, efficiency: 0.205, energyMJPerLitre: 34.2 },
  },
  converter: { capacity: 116, stallRatio: 1.15, couplingPoint: 0.8 },
  gearbox: {
    kind: 'manual',
    ratios: [2.665, 1.564, 1],
    reverse: 3.554,
    finalDrive: 4.88,
    efficiency: 0.84,
    upshiftRpm: { light: 2050, full: 3750 },
    downshiftRpm: { light: 930, full: 1700 },
    shiftTime: 0.46,
  },
  ranges: {
    high: { ratio: 1, topSpeedKmh: 65 * mph, reverseTopKmh: 18 * mph },
    low: { ratio: 1.97, topSpeedKmh: 33 * mph, reverseTopKmh: 9 * mph },
  },
  openDiffLeak: 0.09,
  crawling: {
    diffLockMaxKmh: 5,
    frontLockSteering: 0.85,
    forwardKmh: 6,
    reverseKmh: 5,
    speedGain: 3,
    brakeGain: 1.1,
    extraDroop: 0.025,
    antiRollScale: 0.25,
    damperCompression: 2.3,
    damperRelaxation: 3.3,
  },
  lateralGrip: 0.84,
  rollTorqueScale: 1,
  antiRoll: { front: 3200, rear: 1950 },
  longitudinalGrip: 0.88,
  brakeForce: 8250,
  brakeFrontBias: 0.59,
  handbrakeForce: 3500,
  handbrakeSideGrip: 0.45,
  holdBrakeForce: 9600,
  hillStartHold: 1.2,
  dragArea: 1.43,
  // TM 17½ ft outer turning radius with the outer wheel half a track outboard.
  steering: {
    maxAngleDeg: 25.3,
    minAngleDeg: 6,
    minAngleSpeed: 23,
    keyboardRiseRate: 2.1,
    keyboardReturnRate: 3.5,
    padRate: 7,
  },
  intakeHeight: 0.92,
  intake: { x: 0.34, y: 0.47, z: -0.49 },
  winchMount: { x: 0, y: 0.056, z: -1.58 },
  towPoint: { x: 0, y: 0.083, z: 1.699 },
};

// TM 9-803, windshield clamps. Estimate the folded frame's position from
// photo 01. Share the chassis but keep both the glazing and its collision
// shape on the bonnet for the whole run, including checkpoint retries.
export const willysFolded: VehicleTuning = {
  ...willysTuning,
  willysStyle: 'down',
  bodyBoxes: [...openBody, { cx: 0, cy: 0.652, cz: -0.962, hx: 0.622, hy: 0.021, hz: 0.294 }],
};

// TM 9-803 para 170. The bows swing up from the rear brackets. Only the
// tubes can catch on a branch, not the hanging curtain or the open sides.
// Estimate the two bow envelopes from photos 03 and 34. The rear bow with
// canvas is 69¾ in (1772 mm) high. The same kit is carried in all setups.
export const willysCanvas: VehicleTuning = {
  ...willysTuning,
  willysStyle: 'canvas',
  bodyBoxes: [
    ...willysTuning.bodyBoxes,
    { cx: 0, cy: 1.213, cz: 0.754, hx: 0.677, hy: 0.048, hz: 0.027 },
    { cx: 0, cy: 1.271, cz: 1.511, hx: 0.682, hy: 0.051, hz: 0.027 },
  ],
};

// The same three configurations are used for the player's truck and each
// peer. Unknown values (including older clients with no choice) mean open.
export function willysFor(style: unknown): VehicleTuning {
  return style === 'canvas' ? willysCanvas : style === 'down' ? willysFolded : willysTuning;
}

// Additional moving gauges on either side of the speedometer (Fig 5).
export const willysGauges = {
  amps: { x: -0.023, y: 0.483, radius: 0.027 },
  temp: { x: -0.054, y: 0.416, radius: 0.027 },
};

export const willysCabin: CabinLayout = {
  eye: { x: -0.331, y: 0.968, z: 0.488 },
  pitch: -0.249,
  dialY: 0.483,
  dialZ: -0.161,
  dials: {
    speed: { x: -0.114, radius: 0.05, max: 60, major: 10, minor: 2 },
    // The fuel gauge occupies the slot the other trucks use for a tachometer.
    rpm: { x: -0.205, radius: 0.027, max: 1, major: 0.5, minor: 0.25 },
    oil: { x: -0.174, y: 0.416, radius: 0.027, max: 1, major: 0.5, minor: 0.25 },
  },
  lamps: { xs: [-0.492, -0.464, -0.436, -0.408, -0.38, -0.352, -0.324], y: 0.513, z: -0.167 },
  handbrake: {
    kind: 'pull',
    base: { x: 0.065, y: 0.512, z: -0.172 },
    tip: { x: 0.065, y: 0.512, z: -0.036 },
    travel: 0.091,
  },
  steeringWheel: {
    centre: { x: -0.331, y: 0.706, z: 0.083 },
    columnBase: { x: -0.331, y: 0.31, z: -0.365 },
    radius: 0.206,
    ratio: 13,
    spokes: 3,
  },
};
