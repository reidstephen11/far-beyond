/**
 * The lines of a Quintrex 460 Renegade centre console, in the trailer's frame (see trailers.ts:
 * x right, y up, -z forward, origin on the axle line at the springs' top mounts). The drawn boat
 * and its collision shape both come from here. The 4.65 m hull length is published
 * (https://boatsonline.com.au/boat-review/quintrex/power-boats/quintrex-renegade-460/195), and so is
 * the 2.19 m beam (https://theboatdb.com/boat/quintrex-460-renegade-cc-2022); that review says 2.22 m.
 * The depth and the other curves are estimates from photos. No published depth was found.
 */
const STERN = 1.15,
  LENGTH = 4.65;
const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** Where the chine runs out into the stem (share of the length from the stern). */
const CHINE_END = 0.9;
const keelY = (u: number) => 0.12 + 1.23 * clamp((u - 0.62) / 0.38) ** 1.9;
const chineY = (u: number) => 0.36 + (keelY(CHINE_END) - 0.36) * clamp((u - 0.4) / (CHINE_END - 0.4)) ** 2;

export interface HullSection {
  z: number;
  /** Half width and height at the gunwale and the chine, then the keel's height. */
  gunwale: [number, number];
  chine: [number, number];
  keel: number;
}

/** A cross-section, `u` from the stern (0) to the bow (1). */
export function hullSection(u: number): HullSection {
  const keel = keelY(u);
  return {
    z: STERN - u * LENGTH,
    gunwale: [
      (1.095 - 0.05 * (1 - clamp(u / 0.35)) ** 2) * (1 - clamp((u - 0.42) / 0.58) ** 2.6) + 0.03 * u,
      1.13 + 0.22 * u ** 2,
    ],
    chine:
      u >= CHINE_END ? [0, keel] : [0.87 * (1 - clamp((u - 0.35) / (CHINE_END - 0.35)) ** 2.2), chineY(u)],
    keel,
  };
}

/** The transom leans aft: its foot sits forward of the gunwale by this much (m) at height `y`. */
export function transomRake(u: number, y: number): number {
  return 0.24 * (1 - clamp(u / 0.2)) * clamp((1.13 - y) / 1.01);
}

/** Share of the length from the stern, from a z on the gunwale. */
export const hullShare = (z: number) => (STERN - z) / LENGTH;

/** Points round the outside of the hull (x, y, z in turn) for its convex collision shape. */
export function hullPoints(): number[] {
  const points: number[] = [];
  for (const u of [0, 0.35, 0.55, 0.7, 0.8, 0.9, 1]) {
    const { z, gunwale, chine, keel } = hullSection(u);
    for (const side of [-1, 1])
      for (const [x, y] of [gunwale, chine]) points.push(side * x, y, z - transomRake(u, y));
    points.push(0, keel, z - transomRake(u, keel));
  }
  return points;
}
