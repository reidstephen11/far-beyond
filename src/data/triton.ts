import { perentieTuning } from './perentie';
import type { VehicleTuning } from './vehicle';
import type { CabinLayout } from './vehicles';

// Game estimates for a working single cab with a loaded service body.
// Reuse the four-cylinder diesel's starting, braking and crawl behaviour.
export const tritonTuning: VehicleTuning = {
  ...perentieTuning,
  id: 'triton',
  name: 'PPM Mitsubishi Triton',
  transfer: 'partTime',
  autoHubs: true,
  mass: 2180,
  com: { x: 0, y: 0.285, z: 0.025 },
  inertia: { x: 4320, y: 4630, z: 980 },
  wheelRadius: 0.39,
  wheelWidth: 0.225,
  wheels: [-1.5, 1.5].flatMap((z) => [-0.76, 0.76].map((x) => ({ x, y: 0.32, z, front: z < 0 }))),
  damperCompression: 1.85,
  damperRelaxation: 2.65,
  antiRoll: { front: 8400, rear: 5100 },
  bodyBoxes: [
    ...[-0.435, 0.435].map((cx) => ({ cx, cy: 0.045, cz: 0.1, hx: 0.047, hy: 0.085, hz: 2.35 })),
    { cx: 0, cy: 0, cz: -0.48, hx: 0.29, hy: 0.097, hz: 0.52 },
    { cx: 0, cy: 0.34, cz: -1.57, hx: 0.54, hy: 0.31, hz: 0.61 },
    { cx: 0, cy: 0.32, cz: -2.235, hx: 0.82, hy: 0.235, hz: 0.11 },
    { cx: 0, cy: 0.38, cz: -0.38, hx: 0.864, hy: 0.35, hz: 0.616 },
    { cx: 0, cy: 1.02, cz: -0.17, hx: 0.76, hy: 0.3, hz: 0.4 },
    { cx: 0, cy: 0.9, cz: 1.51, hx: 0.909, hy: 0.535, hz: 1.21 },
    { cx: 0, cy: 0.265, cz: 2.62, hx: 0.9, hy: 0.118, hz: 0.1 },
    { cx: 0, cy: 0.07, cz: 2.135, hx: 0.39, hy: 0.115, hz: 0.39 },
  ],
  engine: {
    ...perentieTuning.engine,
    torqueCurve: [
      [600, 117],
      [1000, 195],
      [1500, 308],
      [2000, 395],
      [2500, 384],
      [3200, 340],
      [3750, 289],
      [4100, 212],
      [4480, 35],
    ],
    airflow: 1450000,
    idleAir: 0.015,
    redlineRpm: 4200,
    inertia: 0.32,
    fuel: { ...perentieTuning.engine.fuel, tankLitres: 75 },
  },
  gearbox: {
    ...perentieTuning.gearbox,
    ratios: [4.31, 2.33, 1.44, 1, 0.79, 0.65],
    reverse: 4.22,
    finalDrive: 3.91,
    shiftTime: 0.4,
  },
  ranges: {
    high: { ratio: 1, topSpeedKmh: 115, reverseTopKmh: 18 },
    low: { ratio: 2.56, topSpeedKmh: 32, reverseTopKmh: 10 },
  },
  steering: { ...perentieTuning.steering, maxAngleDeg: 34 },
  intakeHeight: 1.015,
  intake: { x: -0.52, y: 0.505, z: -2 },
  winchMount: { x: 0, y: 0.193, z: -2.439 },
  towPoint: { x: 0, y: 0.08, z: 2.68 },
  hitch: undefined,
};

export const tritonCabin: CabinLayout = {
  eye: { x: 0.405, y: 1.105, z: 0.012 },
  pitch: -0.155,
  dialY: 0.733,
  dialZ: -0.562,
  dials: {
    speed: { x: 0.502, radius: 0.061, max: 200, major: 20, minor: 10 },
    rpm: { x: 0.308, radius: 0.061, max: 6000, major: 1000, minor: 250 },
    oil: { x: 0.405, radius: 0.024, max: 1, major: 0.5, minor: 0.25 },
  },
  lamps: { xs: [0.315, 0.345, 0.375, 0.405, 0.435, 0.465, 0.495], y: 0.646, z: -0.565 },
  handbrake: {
    kind: 'lever',
    base: { x: 0.075, y: 0.316, z: -0.025 },
    tip: { x: 0.075, y: 0.432, z: -0.23 },
    travel: 0.4,
  },
  steeringWheel: {
    centre: { x: 0.405, y: 0.757, z: -0.326 },
    columnBase: { x: 0.405, y: 0.626, z: -0.635 },
    radius: 0.183,
    ratio: 17,
    spokes: 3,
  },
};
