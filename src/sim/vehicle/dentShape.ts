import type RAPIER from '@dimforge/rapier3d-compat';
import type { VehicleTuning } from '../../data/vehicle';
import type { Dent } from './condition';
import { v3, type Vec3 } from './math';

/** Overlapping hits cannot squeeze a corner through the engine bay (m). */
const MAX_PUSH = 0.3;
/** The average of the folds the drawn metal has, for the collision shape's flat faces. */
export const MEAN_CREASE = 0.64;
/** Collision moves only outside this distance from the centreline: none to all of the dent (m). */
const CORNER_X = [0.45, 0.65] as const;
/** The same, measured from the axle line out towards the end of the vehicle. */
const CORNER_Z = [0, 0.35] as const;
/** Where the outline of a box may bend, back from its corner (m). */
const STEPS = [0, 0.12, 0.28];

/** Add how far a dent moves the point (x, y, z) of the undamaged body. False if it is out of reach. */
export function addDentPush(d: Dent, x: number, y: number, z: number, out: Vec3, crease?: number): boolean {
  const dx = x - d.x,
    dy = y - d.y,
    dz = z - d.z;
  const corner = Math.abs(d.nz) > 0.6 && Math.abs(d.x) > 0.43;
  const q = ((corner ? 1.85 : 1) * dx * dx + dy * dy + dz * dz) / (d.radius * d.radius);
  if (q >= 1) return false;
  // The centre caves in, the folded ridge stands proud and the
  // metal draws in from the adjacent panel at a battered corner.
  const fall = (1 - q) ** 2;
  const fold = crease ?? Math.abs(Math.sin(10 * dy + 4 * dx + 6 * dz));
  const push = d.depth * fall * (1 - 0.29 * fold);
  const tuck = 0.36 * push * Math.min(1, Math.abs(d.x) * 1.6);
  out.x += d.nx * push - Math.sign(d.x) * Math.abs(d.nz) * tuck;
  out.y += d.ny * push + (1 - Math.abs(d.ny)) * push * (0.36 * fold - 0.08);
  out.z += d.nz * push - Math.sign(d.z) * Math.abs(d.nx) * tuck * Math.min(1, Math.abs(d.z) / 2);
  return true;
}

/** Keep the total of several dents within reason. */
export function limitPush(p: Vec3): void {
  const scale = MAX_PUSH / Math.max(MAX_PUSH, Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z));
  p.x *= scale;
  p.y *= scale;
  p.z *= scale;
}

const ramp = (v: number, [from, to]: readonly [number, number]) =>
  Math.min(1, Math.max(0, (v - from) / (to - from)));

/**
 * Moves the corners of a vehicle's collision boxes in with its dents. The middle of the
 * body, the frame rails and the heights of the boxes stay as they were. A box is a plain
 * cuboid until a dent reaches its corner, and again once the dents are gone.
 */
export class DentedCorners {
  private seen: Dent[] = [];
  private readonly bent = new Set<number>();
  private readonly frontAxle: number;
  private readonly rearAxle: number;
  private readonly tmp = v3();

  /** `colliders` starts with one cuboid for each of the tuning's body boxes. */
  constructor(
    private readonly R: typeof RAPIER,
    private readonly tuning: VehicleTuning,
    private readonly colliders: readonly RAPIER.Collider[],
  ) {
    this.frontAxle = Math.min(...tuning.wheels.map((w) => w.z));
    this.rearAxle = Math.max(...tuning.wheels.map((w) => w.z));
  }

  /** Call before a physics step. Does nothing unless a dent is new, deeper or repaired. */
  match(dents: readonly Dent[]): void {
    const seen = this.seen;
    if (seen.length === dents.length && seen.every((d, i) => d === dents[i])) return;
    const pushed = (d: Dent) => d.depth > 0;
    const changed =
      dents.some((d) => pushed(d) && !seen.includes(d)) || seen.some((d) => pushed(d) && !dents.includes(d));
    this.seen = dents.slice();
    if (!changed) return;
    this.tuning.bodyBoxes.forEach((b, k) => {
      // The underside and frame rails do not take dents (see senseBodyContact in vehicle.ts).
      if (!b.panel && b.cy + b.hy <= 0.13) return;
      const points = this.outline(b);
      if (points) {
        this.colliders[k].setShape(new this.R.ConvexPolyhedron(points));
        this.bent.add(k);
      } else if (this.bent.delete(k)) this.colliders[k].setShape(new this.R.Cuboid(b.hx, b.hy, b.hz));
    });
  }

  /** How far the collision shape has moved at a point of the undamaged body. */
  private push(x: number, y: number, z: number): Vec3 {
    const out = this.tmp;
    out.x = out.y = out.z = 0;
    const share =
      ramp(Math.abs(x), CORNER_X) * ramp(Math.max(this.frontAxle - z, z - this.rearAxle), CORNER_Z);
    if (share > 0) for (const d of this.seen) if (d.depth > 0) addDentPush(d, x, y, z, out, MEAN_CREASE);
    out.y = 0;
    limitPush(out);
    out.x *= share;
    out.z *= share;
    return out;
  }

  /** The box's corner points once dented, about its own centre, or null if none has moved. */
  private outline(b: VehicleTuning['bodyBoxes'][number]): Float32Array | null {
    const points: number[] = [];
    let moved = false;
    const add = (x: number, z: number) => {
      for (const y of [b.cy - b.hy, b.cy + b.hy]) {
        const p = this.push(x, y, z);
        if (Math.hypot(p.x, p.z) > 0.002) moved = true;
        points.push(x + p.x - b.cx, y - b.cy, z + p.z - b.cz);
      }
    };
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const x = b.cx + sx * b.hx,
          z = b.cz + sz * b.hz;
        for (const step of STEPS) {
          if (step < b.hx) add(x - sx * step, z);
          if (step > 0 && step < b.hz) add(x, z - sz * step);
        }
        // Hold the box to its old line where the corner ends.
        if (Math.abs(sx * CORNER_X[0] - b.cx) < b.hx) add(sx * CORNER_X[0], z);
        const axle = sz < 0 ? this.frontAxle : this.rearAxle;
        if (Math.abs(axle - b.cz) < b.hz) add(x, axle);
      }
    return moved ? new Float32Array(points) : null;
  }

  /**
   * Take a point touched on box `k` back to where it was on the undamaged body, which is
   * how dents and paint marks are stored.
   */
  unbend(k: number, point: Vec3): void {
    if (!this.bent.has(k)) return;
    const b = this.tuning.bodyBoxes[k];
    const { x, y, z } = point;
    const inside = (v: number, c: number, h: number) => Math.min(c + h, Math.max(c - h, v));
    for (let i = 0; i < 4; i++) {
      const p = this.push(point.x, y, point.z);
      point.x = inside(x - p.x, b.cx, b.hx);
      point.z = inside(z - p.z, b.cz, b.hz);
    }
  }
}
