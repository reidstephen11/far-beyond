import type { GullyInfo, GullySegment } from './features';

/**
 * The shape of a washout's lips and floor as they wear (v2.42, the hole v2.45). Each lip
 * starts as the box it has always been; cars driving its edge round it off into a slope, and
 * wheels spinning at it cut it back square and dig a hole in the floor at its foot. The
 * shapes are shared by the colliders and the drawing, so the wheels feel what you see.
 */

/** A fully rounded edge is cut back this far from the gap (m)... */
export const ROUND_RUN = 0.9;
/** ...and down this share of the washout's depth. */
export const ROUND_DROP = 0.75;
/** A hole at the foot of a lip is its full depth this far out from the wall (m), fading to nothing mid-gap. */
export const SCOUR_FULL = 0.4;
/** Facets in a rounded edge. */
const ROUND_FACETS = 5;

/**
 * A lip's outline across the washout, as [lat, y] points: the foot of its face, the top of
 * its face (the edge), its top at the outer side, and the bottom there.
 */
export type LipSection = [[number, number], [number, number], [number, number], [number, number]];

/**
 * The outline of a lip box (centred `off` across the washout, on side `sgn`), as the
 * collider turns it (src/sim/physics.ts `boxQuat`: roll about the box's own z, then yaw).
 */
export function boxSection(
  box: { y: number; hx: number; hy: number; roll?: number },
  off: number,
  sgn: number,
): LipSection {
  const r = box.roll ?? 0;
  // The box's local +x runs towards side 0 (across = -x), its local y up.
  const at = (x: number, y: number): [number, number] => [
    off - (x * Math.cos(r) - y * Math.sin(r)),
    box.y + x * Math.sin(r) + y * Math.cos(r),
  ];
  const ib = at(sgn * box.hx, -box.hy);
  const it = at(sgn * box.hx, box.hy);
  const ot = at(-sgn * box.hx, box.hy);
  const ob = at(-sgn * box.hx, -box.hy);
  return [ib, it, ot, ob];
}

/** A convex solid: points in world space (x, y, z) and its faces, wound outwards. */
export interface Hull {
  points: Float32Array;
  faces: number[][];
}

/** A point `along` the washout and `lat` across it (signed, + towards side 1), to world x, z. */
export function washoutPoint(g: GullyInfo, along: number, lat: number): [number, number] {
  return [g.def.x + g.dirX * along - g.dirZ * lat, g.def.z + g.dirZ * along + g.dirX * lat];
}

/** World x, z to [along, lat] for this washout. */
export function washoutLocal(g: GullyInfo, x: number, z: number): [number, number] {
  const dx = x - g.def.x;
  const dz = z - g.def.z;
  return [dx * g.dirX + dz * g.dirZ, -dx * g.dirZ + dz * g.dirX];
}

/**
 * A prism from two matching outlines across the washout, at the segment's start and end.
 * Each outline is [lat, y] pairs going round the shape.
 */
function prism(g: GullyInfo, seg: GullySegment, ends: [number, number][][]): Hull {
  const n = ends[0].length;
  const points = new Float32Array(n * 2 * 3);
  for (let e = 0; e < 2; e++) {
    const a = e === 0 ? seg.a0 : seg.a1;
    ends[e].forEach(([lat, y], i) => {
      const [x, z] = washoutPoint(g, a, lat);
      points.set([x, y, z], (e * n + i) * 3);
    });
  }
  const faces: number[][] = [
    Array.from({ length: n }, (_, i) => i),
    Array.from({ length: n }, (_, i) => n + i),
  ];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    faces.push([i, j, n + j, n + i]);
  }
  // Wind each face outwards from the middle of the solid.
  let cx = 0,
    cy = 0,
    cz = 0;
  for (let i = 0; i < n * 2; i++) {
    cx += points[i * 3];
    cy += points[i * 3 + 1];
    cz += points[i * 3 + 2];
  }
  cx /= n * 2;
  cy /= n * 2;
  cz /= n * 2;
  for (const f of faces) {
    // Newell's normal, then compare with the way out from the middle.
    let nx = 0,
      ny = 0,
      nz = 0,
      fx = 0,
      fy = 0,
      fz = 0;
    for (let k = 0; k < f.length; k++) {
      const p = f[k] * 3;
      const q = f[(k + 1) % f.length] * 3;
      nx += (points[p + 1] - points[q + 1]) * (points[p + 2] + points[q + 2]);
      ny += (points[p + 2] - points[q + 2]) * (points[p] + points[q]);
      nz += (points[p] - points[q]) * (points[p + 1] + points[q + 1]);
      fx += points[p];
      fy += points[p + 1];
      fz += points[p + 2];
    }
    fx = fx / f.length - cx;
    fy = fy / f.length - cy;
    fz = fz / f.length - cz;
    if (nx * fx + ny * fy + nz * fz < 0) f.reverse();
  }
  return { points, faces };
}

/** A lip's outline across the washout, as [lat, y] points, its edge rounded by `round` (0..1). */
function lipOutline(g: GullyInfo, seg: GullySegment, side: 0 | 1, round: number): [number, number][] {
  const [ib, it, ot, ob] = seg.lips[side];
  const outline: [number, number][] = [ib];
  if (round < 0.01) outline.push(it);
  else {
    // A quarter ellipse from the face (`drop` down it) round to the top (`run` back along it).
    const run = ROUND_RUN * round;
    const drop = ROUND_DROP * g.def.depth * round;
    const unit = (to: [number, number]) => {
      const d = Math.hypot(to[0] - it[0], to[1] - it[1]);
      return [(to[0] - it[0]) / d, (to[1] - it[1]) / d];
    };
    const [tx, ty] = unit(ot);
    const [fx, fy] = unit(ib);
    for (let j = 0; j <= ROUND_FACETS; j++) {
      const th = (j / ROUND_FACETS) * (Math.PI / 2);
      const back = run * (1 - Math.cos(th));
      const down = drop * (1 - Math.sin(th));
      outline.push([it[0] + tx * back + fx * down, it[1] + ty * back + fy * down]);
    }
  }
  outline.push(ot, ob);
  return outline;
}

/** One lip of a segment (`side` 0 or 1), its edge rounded by `round` (0..1). */
export function lipHull(g: GullyInfo, seg: GullySegment, side: 0 | 1, round: number): Hull {
  const outline = lipOutline(g, seg, side, round);
  return prism(g, seg, [outline, outline]);
}

/**
 * Height of the top of a lip rounded by `round` at `lat` across the washout, or null where the
 * lip isn't (v2.51: the boards' preview of a ramp not yet dug).
 */
export function lipTopAt(
  g: GullyInfo,
  seg: GullySegment,
  side: 0 | 1,
  round: number,
  lat: number,
): number | null {
  const outline = lipOutline(g, seg, side, round);
  let top: number | null = null;
  for (let i = 0; i < outline.length; i++) {
    const [a, ay] = outline[i];
    const [b, by] = outline[(i + 1) % outline.length];
    if (lat < Math.min(a, b) || lat > Math.max(a, b)) continue;
    const y = b === a ? Math.max(ay, by) : ay + ((lat - a) / (b - a)) * (by - ay);
    if (top === null || y > top) top = y;
  }
  return top;
}
/** Height of the step a wheel at the foot of a lip must climb (m), for tests and notes. */
export function stepHeight(depth: number, round: number): number {
  return depth * (1 - ROUND_DROP * round);
}

/** Deepest hole that can be dug at the foot of a lip (m). */
export function scourDepth(depth: number): number {
  return Math.min(depth * 0.5, 0.3);
}

/**
 * How far the floor at `lat` across a washout is dug down by holes at the foot of its lips
 * (`scour` 0..1 each side): the full depth near the wall, fading to nothing mid-gap.
 */
export function holeDepth(g: GullyInfo, lat: number, scour: [number, number]): number {
  const half = g.def.gap / 2;
  if (Math.abs(lat) > half) return 0;
  const side = lat < 0 ? 0 : 1;
  const full = Math.min(SCOUR_FULL, half * 0.6);
  const out = half - Math.abs(lat);
  return scourDepth(g.def.depth) * scour[side] * Math.min(1, Math.max(0, (half - out) / (half - full)));
}

/** Each 1 m cell of the ground under a washout's floor is split this many ways along each side. */
export const FLOOR_SUB = 4;

/**
 * The floor of a washout's gap as triangles: the ground's own 1 m cells under it (`sample`
 * gives the ground's height at a sample, as it was), each split FLOOR_SUB ways in the same
 * plane, and dug down by `dig` (m at a point along and across the washout). Undug, it is
 * exactly the ground that was there.
 */
export function floorMesh(
  g: GullyInfo,
  halfX: number,
  halfZ: number,
  sample: (ix: number, iz: number) => number,
  dig: (along: number, lat: number) => number,
): { points: Float32Array; indices: Uint32Array } {
  const half = g.def.gap / 2;
  const reach = Math.max(...g.segments.map((s) => Math.max(Math.abs(s.a0), Math.abs(s.a1))));
  const r = Math.ceil(reach + half) + 2;
  const points: number[] = [];
  const indices: number[] = [];
  const n = FLOOR_SUB;
  for (let iz = Math.floor(g.def.z + halfZ - r); iz <= Math.ceil(g.def.z + halfZ + r); iz++)
    for (let ix = Math.floor(g.def.x + halfX - r); ix <= Math.ceil(g.def.x + halfX + r); ix++) {
      // Cells any part of which lies in the gap, between the lips' ends.
      let near = false;
      for (const [cx, cz] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
        [0.5, 0.5],
      ]) {
        const [along, lat] = washoutLocal(g, ix + cx - halfX, iz + cz - halfZ);
        if (Math.abs(along) <= reach && Math.abs(lat) <= half + 0.75) near = true;
      }
      if (!near) continue;
      const h00 = sample(ix, iz);
      const h10 = sample(ix + 1, iz);
      const h01 = sample(ix, iz + 1);
      const h11 = sample(ix + 1, iz + 1);
      // The ground's own split: tx + tz <= 1 on the h00 side.
      const height = (tx: number, tz: number) =>
        tx + tz <= 1
          ? h00 + tx * (h10 - h00) + tz * (h01 - h00)
          : h11 + (1 - tx) * (h01 - h11) + (1 - tz) * (h10 - h11);
      const first = points.length / 3;
      for (let j = 0; j <= n; j++)
        for (let i = 0; i <= n; i++) {
          const x = ix + i / n - halfX;
          const z = iz + j / n - halfZ;
          const [along, lat] = washoutLocal(g, x, z);
          points.push(x, height(i / n, j / n) - dig(along, lat), z);
        }
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const a = first + j * (n + 1) + i;
          const b = a + 1;
          const c = a + n + 1;
          const d = c + 1;
          // Split each small square the same way as the cell (a diagonal from b to c), so
          // undug it lies exactly on the ground's two triangles; wound to face up.
          indices.push(a, c, b, b, c, d);
        }
    }
  return { points: new Float32Array(points), indices: new Uint32Array(indices) };
}
