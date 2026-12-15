import { patrolTuning } from './patrol';
import type { VehicleTuning } from './vehicle';

// Long-wheelbase Y60. TB42 petrol anchors from the Australian five-speed:
// https://www.carsales.com.au/research/nissan/patrol/1991/no-badge/e1c3c5a8-24ff-4b8c-b96b-dffae124ea5f/
// The wagon runs 35-inch tyres, including the rear spare. Width, wheel size,
// loaded weight, suspension height and intermediate torque figures are estimates.
const tyreRadius = (35 * 0.0254) / 2;
export const gqTuning: VehicleTuning = {
  ...patrolTuning,
  id: 'gq',
  name: 'GQ Patrol',
  mass: 2230,
  com: { x: 0, y: 0.235, z: -0.065 },
  inertia: { x: 4290, y: 4530, z: 1160 },
  wheelRadius: tyreRadius,
  wheelWidth: 0.318,
  wheels: patrolTuning.wheels.map((w) => ({ ...w, x: Math.sign(w.x) * 0.806 })),
  suspensionRestLength: 0.598,
  suspensionTravel: 0.3,
  bodyBoxes: [
    // The narrow exposed chassis horns end just ahead of the front crossmember.
    ...[-1, 1].map((side) => ({ cx: side * 0.368, cy: 0.02, cz: -1.59, hx: 0.051, hy: 0.085, hz: 0.745 })),
    ...[-1, 1].map((side) => ({ cx: side * 0.47, cy: 0.02, cz: 0.72, hx: 0.05, hy: 0.09, hz: 1.51 })),
    { cx: 0.06, cy: -0.03, cz: -0.2, hx: 0.21, hy: 0.09, hz: 0.32 },
    { cx: 0, cy: 0.17, cz: 0.14, hx: 0.64, hy: 0.06, hz: 2.24 },
    { cx: 0, cy: 0.42, cz: -0.01, hx: 0.89, hy: 0.34, hz: 0.94 },
    { cx: 0, cy: 0.46, cz: -1.63, hx: 0.68, hy: 0.22, hz: 0.66 },
    { cx: 0, cy: 0.43, cz: -2.16, hx: 0.86, hy: 0.18, hz: 0.135 },
    { cx: 0, cy: 0.48, cz: 1.78, hx: 0.64, hy: 0.31, hz: 0.68 },
    { cx: 0, cy: 1.04, cz: 0.87, hx: 0.836, hy: 0.27, hz: 1.58 },
    { cx: 0, cy: 0.095, cz: 2.52, hx: 0.89, hy: 0.083, hz: 0.094 },
    { cx: 0.321, cy: 0.65, cz: 2.64, hx: tyreRadius - 0.01, hy: tyreRadius - 0.01, hz: 0.15 },
  ],
  engine: {
    idleRpm: 725,
    crankSeconds: 0.92,
    crankRpm: 195,
    redlineRpm: 5000,
    torqueCurve: [
      [600, 163],
      [1000, 224],
      [1500, 276],
      [2000, 306],
      [2500, 322],
      [2800, 325],
      [3450, 314],
      [3900, 301],
      [4200, 284],
      [4650, 244],
      [5000, 204],
      [5350, 48],
    ],
    airflow: 1350000,
    topEnd: { fromRpm: 2800, air: 0.086 },
    idleAir: 0.019,
    throttleCurve: 1.48,
    idleGovernor: 0.11,
    idleDroop: 110,
    friction: { base: 16, perRpm: 0.01, pumpingPerRpm: 0.016 },
    inertia: 0.355,
    engineBrake: 132,
    fuel: { tankLitres: 90, idleLitresPerHour: 1.36, efficiency: 0.245, energyMJPerLitre: 34.2 },
  },
  converter: { capacity: 105, stallRatio: 1.22, couplingPoint: 0.8 },
  gearbox: {
    ...patrolTuning.gearbox,
    // Carburetted 4.2 petrol, with the optional 4.11 axles.
    // https://www.mbs.id.au/tuning/Manuals/GQ-Patrol-Service-Manual.pdf#page=642
    reverse: 4.245,
    upshiftRpm: { light: 2320, full: 4540 },
    downshiftRpm: { light: 1175, full: 2400 },
    shiftTime: 0.43,
  },
  // No raised snorkel. The stock intake sits up under the bonnet.
  intakeHeight: 0.602 + 0.15 + tyreRadius,
  intake: { x: 0.58, y: 0.602, z: -1.54 },
  winchMount: { x: 0, y: 0.126, z: -2.313 },
  towPoint: { x: 0, y: 0.013, z: 2.687 },
};
