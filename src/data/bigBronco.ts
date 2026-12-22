import type { VehicleTuning } from './vehicle';
import type { CabinLayout } from './vehicles';

/**
 * A 1979 full-size Ford Bronco built for hard trails. Ford's 104-inch wheelbase stays, with the roof
 * behind the cab gone. The real truck has a solid front axle on coils and a leaf-sprung rear. This one has
 * coils and links at both ends, one-ton axles, 42-inch tyres on 17-inch beadlocks, a stroked
 * big-block V8 with a big cam, a C6 automatic and a 3.8:1 transfer case.
 * Same frame as the other vehicles: x right, y up, z back, origin 0.12 m above the parked hubs, so
 * the ground is about 0.65 m below it.
 *
 * Wheelbase, length and width: https://over-drive-magazine.com/2023/06/26/1978-ford-bronco-fact-sheet/
 * Tank options are on the same sheet.
 * A real 1979 Bronco with a built 460 and a big cam, the engine this stroked 545 starts from:
 * https://classiccars.com/listings/view/1240106/1979-ford-bronco-for-sale-in-holland-mi-49423
 * A half-cab trail build with the 460 and C6: https://www.blueovaltrucks.com/?p=13932
 * The torque peak follows an owner's 545 dyno run, about 650 lb-ft from 3000 rpm:
 * https://www.ford-trucks.com/forums/475589-engine-dynod.html
 * Track, weight, travel, centre of mass and the torque curve's low end are estimates.
 */
const R = 0.533;
const TRACK = 0.9;
const HALF_BASE = 1.321;
const MOUNT_Y = 0.32;

export const bigBroncoTuning: VehicleTuning = {
  id: 'bigbronco',
  transfer: 'partTime',
  name: 'Bronco ’79 trail rig',
  // About 2.1 t from the factory, less the rear roof, plus axles, tyres, cage, bars and gear.
  mass: 2850,
  // Heavy axles and tyres hold it down: about 0.88 m off the ground.
  com: { x: 0, y: 0.23, z: -0.06 },
  inertia: { x: 5000, y: 5300, z: 1650 },
  wheelRadius: R,
  wheelWidth: 0.356,
  wheels: [
    { x: -TRACK, y: MOUNT_Y, z: -HALF_BASE, front: true },
    { x: TRACK, y: MOUNT_Y, z: -HALF_BASE, front: true },
    { x: -TRACK, y: MOUNT_Y, z: HALF_BASE, front: false },
    { x: TRACK, y: MOUNT_Y, z: HALF_BASE, front: false },
  ],
  // 0.15 m of sag and 0.16 m of bump travel above that.
  suspensionRestLength: 0.593,
  suspensionTravel: 0.31,
  springStiffness: 16,
  damperCompression: 1.7,
  damperRelaxation: 2.5,
  maxSuspensionForce: 82000,
  bodyBoxes: [
    // Chassis rails, and the skid plate under the gearbox and transfer case.
    { cx: -0.38, cy: 0.09, cz: 0.735, hx: 0.04, hy: 0.075, hz: 1.515 },
    { cx: 0.38, cy: 0.09, cz: 0.735, hx: 0.04, hy: 0.075, hz: 1.515 },
    { cx: -0.315, cy: 0.09, cz: -1.45, hx: 0.04, hy: 0.075, hz: 0.68 },
    { cx: 0.315, cy: 0.09, cz: -1.45, hx: 0.04, hy: 0.075, hz: 0.68 },
    { cx: 0, cy: 0.03, cz: -0.15, hx: 0.34, hy: 0.05, hz: 0.55 },
    // Engine bay between the front wheels, and the bonnet and wings over them.
    { cx: 0, cy: 0.45, cz: -1.35, hx: 0.36, hy: 0.32, hz: 0.66 },
    { cx: 0, cy: 0.76, cz: -1.32, hx: 0.92, hy: 0.1, hz: 0.66 },
    // Doors and sill tubes, the bed between the rear wheels, its sides, and the cab.
    { cx: 0, cy: 0.5, cz: 0.02, hx: 0.98, hy: 0.42, hz: 0.68 },
    { cx: 0, cy: 0.45, cz: 1.35, hx: 0.49, hy: 0.14, hz: 0.65 },
    { cx: 0, cy: 0.8, cz: 1.35, hx: 0.96, hy: 0.14, hz: 0.98 },
    { cx: 0, cy: 0.5, cz: 2.12, hx: 0.94, hy: 0.26, hz: 0.2 },
    { cx: 0, cy: 1.22, cz: 0.05, hx: 0.76, hy: 0.32, hz: 0.52 },
    // The cage over the bed, and both plate bars.
    { cx: 0, cy: 1.2, cz: 1.25, hx: 0.7, hy: 0.3, hz: 0.62 },
    { cx: 0, cy: 0.17, cz: -2.16, hx: 0.6, hy: 0.12, hz: 0.18 },
    { cx: 0, cy: 0.22, cz: -2.05, hx: 0.95, hy: 0.07, hz: 0.09 },
    { cx: 0, cy: 0.27, cz: 2.42, hx: 0.94, hy: 0.09, hz: 0.09 },
  ],
  bumpRadius: 0.32,
  bodyFriction: 0.45,
  wheelImpactSpeed: 1.2,
  bodyKnockImpulse: 200,

  engine: {
    // The cam costs torque down low and makes the idle surge; it pulls hard from 2500.
    idleRpm: 850,
    crankSeconds: 1.2,
    crankRpm: 175,
    redlineRpm: 5800,
    torqueCurve: [
      [600, 300],
      [1000, 440],
      [1500, 580],
      [2000, 700],
      [2500, 800],
      [3000, 865],
      [3500, 880],
      [4000, 870],
      [4500, 835],
      [5000, 780],
      [5500, 700],
      [5800, 640],
      [6050, 380],
      [6300, 60],
    ],
    airflow: 4500000,
    topEnd: { fromRpm: 3000, air: 0.06 },
    idleAir: 0.033,
    throttleCurve: 1.6,
    idleGovernor: 0.08,
    idleDroop: 150,
    friction: { base: 26, perRpm: 0.016, pumpingPerRpm: 0.028 },
    inertia: 0.42,
    engineBrake: 200,
    // Ford's optional 32 US gal capacity, here as a fuel cell in the bed. Idle use is an estimate.
    fuel: { tankLitres: 121, idleLitresPerHour: 3.4, efficiency: 0.23, energyMJPerLitre: 34.2 },
  },
  // A loose converter for the cam: stalls at about 2300 rpm.
  converter: { capacity: 87, stallRatio: 1.6, couplingPoint: 0.85 },
  gearbox: {
    kind: 'automatic',
    // Ford C6.
    ratios: [2.46, 1.46, 1.0],
    reverse: 2.18,
    finalDrive: 5.38,
    efficiency: 0.83,
    upshiftRpm: { light: 2300, full: 5400 },
    downshiftRpm: { light: 1250, full: 2900 },
    shiftTime: 0.35,
  },
  ranges: {
    high: { ratio: 1, topSpeedKmh: 140, reverseTopKmh: 20 },
    low: { ratio: 3.8, topSpeedKmh: 45, reverseTopKmh: 12 },
  },
  openDiffLeak: 0.1,
  crawling: {
    diffLockMaxKmh: 5,
    frontLockSteering: 0.85,
    forwardKmh: 5,
    reverseKmh: 4,
    speedGain: 3,
    brakeGain: 1.1,
    extraDroop: 0.07,
    antiRollScale: 0.18,
    damperCompression: 2.1,
    damperRelaxation: 2.9,
  },
  lateralGrip: 0.9,
  rollTorqueScale: 1.0,
  antiRoll: { front: 9500, rear: 8000 },
  longitudinalGrip: 0.95,
  brakeForce: 24000,
  brakeFrontBias: 0.6,
  handbrakeForce: 8500,
  handbrakeSideGrip: 0.45,
  holdBrakeForce: 24000,
  hillStartHold: 1.2,
  dragArea: 2.7,
  steering: {
    maxAngleDeg: 34,
    minAngleDeg: 7,
    minAngleSpeed: 26,
    keyboardRiseRate: 2.3,
    keyboardReturnRate: 3.7,
    padRate: 7,
  },
  // Three butterflies in the scoop through the bonnet.
  intakeHeight: 1.16 + R + 0.12,
  intake: { x: 0, y: 1.16, z: -1.52 },
  winchMount: { x: 0, y: 0.16, z: -2.42 },
  towPoint: { x: 0, y: -0.14, z: 2.62 },
  // A drop mount puts the ball back at trailer height.
  hitch: { x: 0, y: -0.05, z: 2.62 },
};

/** Left-hand drive, with a big tacho straight ahead so the cam's surging idle shows. */
export const bigBroncoCabin: CabinLayout = {
  eye: { x: -0.42, y: 1.27, z: 0.16 },
  pitch: -0.13,
  dialY: 0.92,
  dialZ: -0.4,
  dials: {
    speed: { x: -0.6, radius: 0.058, max: 160, major: 20, minor: 10 },
    rpm: { x: -0.42, radius: 0.09, max: 8000, major: 1000, minor: 500, needle: '#C3301F' },
    oil: { x: -0.268, radius: 0.034, max: 1, major: 0.5, minor: 0.25 },
  },
  lamps: { xs: [-0.6, -0.54, -0.48, -0.42, -0.36, -0.3, -0.24], y: 0.795, z: -0.388 },
  handbrake: {
    kind: 'lever',
    base: { x: -0.13, y: 0.46, z: 0.04 },
    tip: { x: -0.13, y: 0.68, z: -0.12 },
    travel: 0.55,
  },
  steeringWheel: {
    centre: { x: -0.42, y: 0.95, z: -0.17 },
    columnBase: { x: -0.42, y: 0.74, z: -0.47 },
    radius: 0.18,
    ratio: 15,
    spokes: 3,
  },
};
