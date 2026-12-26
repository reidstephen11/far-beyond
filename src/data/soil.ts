import { SurfaceId } from './surfaces';

/** How far wheels go down into soft ground, and what it costs to be down there. */
export interface SoftGround {
  /** Track left by a tyre that just rolls over it (m), for a truck of ordinary weight. */
  press: number;
  /** The deepest a spinning wheel digs itself (m). */
  dig: number;
  /** How fast a fully spinning wheel digs (m/s). */
  rate: number;
  /** Dry ground gives this fraction as much as soaked ground. */
  dry: number;
  /** Wetness (0..1) up to which the ground counts as dry. Beyond it, it softens quickly at first. */
  dampFrom?: number;
  /**
   * A spinning wheel that creeps forward cuts a trench this share as deep as one digging on the spot.
   * Left out, the ground falls back in and the wheel climbs out.
   */
  trench?: number;
}

/**
 * Ground that takes a wheel track. Creek beds are left out: the water fills a track as fast as it is
 * made. Salt gives way by its own rules (`saltTuning`), so here it only keeps the shape of the hole.
 */
export const softGround: Partial<Record<SurfaceId, SoftGround>> = {
  [SurfaceId.Mud]: { press: 0.06, dig: 0.24, rate: 0.09, dry: 0.7, trench: 0.6 },
  [SurfaceId.BlackSoil]: { press: 0.07, dig: 0.26, rate: 0.1, dry: 0.4, trench: 0.6 },
  [SurfaceId.Sand]: { press: 0.035, dig: 0.22, rate: 0.08, dry: 1 },
  [SurfaceId.Clay]: { press: 0.03, dig: 0.2, rate: 0.075, dry: 0.15, trench: 0.6 },
  [SurfaceId.Grass]: { press: 0.012, dig: 0.1, rate: 0.03, dry: 0 },
  // Packed hard while it is dry. Rain, or a wet patch, turns it to mud.
  [SurfaceId.Dirt]: { press: 0.025, dig: 0.2, rate: 0.075, dry: 0, dampFrom: 0.25, trench: 0.6 },
  [SurfaceId.Salt]: { press: 0, dig: 0, rate: 0, dry: 1 },
};

/** How much of its full softness this ground has now (0..1). */
export function softened(g: SoftGround, wetness: number): number {
  const from = g.dampFrom ?? 0;
  const wet = Math.min(1, Math.max(0, (wetness - from) / (1 - from)));
  return g.dry + (1 - g.dry) * (from ? Math.sqrt(wet) : wet);
}

export const soilTuning = {
  /** No wheel goes down further than this share of its radius. */
  deepest: 0.62,
  /** Drag of a wheel down its own hole, as a share of its load for each wheel radius it is down. */
  drag: 0.35,
  /** Height a wheel climbs out of its hole for each metre it rolls. */
  climb: 0.45,
  /** Speed (m/s) at which the truck outruns the trench its spinning wheels cut. */
  churnSpeed: 5,
  /** Height gained each second on a recovery board, or on ground that is firm (m/s). */
  firm: 0.35,
  /** Seconds a wheel takes to settle into soft ground, or into a track that is already there. */
  settle: 0.15,
} as const;
