import type { VehicleId } from './vehicle';

/**
 * The space inside each body that keeps water out, in the vehicle's frame (m). Measured from
 * the drawn bodies: the floor under the mats, the firewall, the tailgate (the back of the cab
 * on a ute) and a half width that ends inside the doors, between the lining and the outer skin.
 */
export interface CabinSpace {
  halfWidth: number;
  floor: number;
  top: number;
  front: number;
  rear: number;
  /** A body that narrows towards the firewall: its half width there, and where it is full width (z). */
  nose?: { halfWidth: number; from: number };
  /** Bottom of an open doorway. Water over this pours straight in. */
  sill?: number;
}

export const cabinSpaces: Partial<Record<VehicleId, CabinSpace>> = {
  shortie: {
    halfWidth: 0.755,
    floor: 0.17,
    top: 1.35,
    front: -0.42,
    rear: 1.87,
    nose: { halfWidth: 0.68, from: 0.3 },
  },
  perentie: { halfWidth: 0.86, floor: 0.17, top: 1.75, front: -0.76, rear: 2.29 },
  triton: { halfWidth: 0.83, floor: 0.16, top: 1.55, front: -0.9, rear: 0.4 },
  rodeo: { halfWidth: 0.81, floor: 0.16, top: 1.5, front: -0.88, rear: 0.72 },
  ranger: { halfWidth: 0.88, floor: 0.17, top: 1.55, front: -0.96, rear: 1.0 },
  sooty80: { halfWidth: 0.87, floor: 0.16, top: 1.35, front: -0.81, rear: 2.35 },
  willys: {
    halfWidth: 0.695,
    floor: 0.09,
    top: 1.3,
    front: -0.45,
    rear: 1.56,
    nose: { halfWidth: 0.54, from: -0.08 },
    sill: 0.42,
  },
  rangie: { halfWidth: 0.81, floor: 0.11, top: 1.45, front: -0.5, rear: 2.33 },
  bronco: { halfWidth: 0.81, floor: 0.09, top: 1.45, front: -0.56, rear: 1.95 },
  bigbronco: { halfWidth: 0.92, floor: 0.2, top: 1.7, front: -0.69, rear: 2.24 },
  f150: { halfWidth: 0.92, floor: 0.13, top: 1.45, front: -0.85, rear: 0.45 },
  prado: { halfWidth: 0.86, floor: 0.14, top: 1.4, front: -0.8, rear: 2.24 },
  xlt: { halfWidth: 0.86, floor: 0.1, top: 1.2, front: -0.9, rear: 1.0 },
  gq: { halfWidth: 0.86, floor: 0.16, top: 1.5, front: -0.78, rear: 2.4 },
  jeep: { halfWidth: 0.74, floor: 0.12, top: 1.45, front: -0.5, rear: 1.7 },
};

/**
 * How fast water gets past the door seals and grommets: the inside rises at `seep` m/s with a
 * metre of water pushing in, less as the levels even out. With 40 cm outside the doors that is
 * about 10 cm in the first 20 s. It runs back out through the same gaps and the floor bungs.
 */
export const cabinWaterTuning = { seep: 0.009, drain: 0.018, pour: 0.6 };
