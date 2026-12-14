import type { GullyInfo } from './features';
import { ROUND_RUN, washoutLocal } from './washoutShape';

/**
 * How the washouts' edges have worn over the run (v2.42; holes v2.45). A wheel rolling over a
 * lip's edge, or pushing steadily against it without spinning, wears it round, so the more an
 * edge is driven the easier it gets. A wheel spinning at a lip, on the floor at its foot or
 * scrabbling on its edge, cuts it back square and digs a hole at its foot, so an edge you
 * spin at gets harder, and harder than it started. Kept for the whole run, through restarts
 * from camp.
 */

/** Rounding per metre a wheel rolls, not spinning, across a lip's edge. */
export const ROUND_PER_M = 0.12;
/** Hole dug per second (share of the deepest) by a fully spinning wheel at the foot of a lip. */
export const DIG_PER_S = 0.04;
/** Rounding cut away per second by a fully spinning wheel at a lip. */
export const SHARPEN_PER_S = 0.08;
/**
 * Rounding per second by a wheel pushing steadily, without spinning, against a lip: the edge
 * crumbles under it, so a patient driver gets through a fresh washout in a minute or so.
 */
export const PUSH_PER_S = 0.02;
/**
 * A lip keeps its square shape, and the floor its own, until it is this far worn or dug, so a
 * car that only drops in once leaves it as it was.
 */
export const SHOWS_FROM = 0.1;
/**
 * The hole at a lip's foot only shows once it is this far dug: a moment's wheelspin throws
 * some sand but leaves no hole. About nine seconds of hard spinning.
 */
export const HOLE_FROM = 0.35;
/** How round recovery boards leave the lip they are laid against: dug into a ramp under them (v2.47). */
export const RAMP_ROUND = 1;
/** A board reaching this far onto a lip past its edge (m) has the lip dug under it. */
const RAMP_REACH = 0.3;
/** A quarter throttle or more pushes as hard as it can without spinning. */
const PUSH_THROTTLE = 0.25;
/** Above this throttle, a stalled wheel is driven hard enough to dig rather than push. */
const HARD_THROTTLE = 0.5;
/** Below this speed (m/s) the car has stopped: a tyre held there flat out is digging, not climbing. */
const STOPPED_SPEED = 0.05;
/** Pushing counts at this speed (m/s) or slower; faster, the wheel is rolling across the floor. */
const PUSH_SPEED = 0.5;
/** Share of a wheel's wear given to the segment either side of the one it is on. */
const SPREAD = 0.5;
/** Spin below this share is the tyre working normally, and digs nothing. */
const SPIN_FROM = 0.3;
/** The edge zone: this far back from where the edge now starts (m). */
const EDGE_ZONE = 0.35;
/** A segment's shape is remade when its wear moves this much since the last time. */
const REBUILD_STEP = 0.04;

/** A washout's collider: which gully, which lip (or the floor), and the segments it covers. */
export interface WashoutPiece {
  gully: number;
  side: 0 | 1 | 'floor';
  /** Indices into the gully's `segments` (one, or the two halves of an unworn box). */
  segs: number[];
}

/** A piece of one lip: which washout, which segment, which side. */
export interface RampPiece {
  gully: number;
  seg: number;
  side: 0 | 1;
}

export class WashoutWear {
  /** [gully][segment][side]: how round each lip is now (0 square .. 1 a slope). */
  private readonly now: number[][][];
  /** The rounding the shapes were last made with (0 until it shows). */
  private readonly built: number[][][];
  /** [gully][segment][side]: how deep the hole at each lip's foot is (0 .. 1 the deepest). */
  private readonly dugNow: number[][][];
  private readonly dugBuilt: number[][][];
  private readonly pieces = new Map<number, WashoutPiece>();
  /** The ground's collider: a wheel on it inside a washout's gap is on the floor. */
  terrainHandle = -1;
  /**
   * Per washout, once a hole has been dug in it: its floor as triangles (the ground as it was,
   * dug at the lips' feet: `floorMesh` in washoutShape.ts). The ground under the gap is then
   * cut deeper, and this is the floor felt and drawn.
   */
  readonly floors: ({ points: Float32Array; indices: Uint32Array } | undefined)[] = [];
  private readonly dirty = new Set<string>();
  private readonly floorDirty = new Set<string>();
  /** Bumped whenever a segment's shape changes, for the drawing. */
  version = 0;

  constructor(readonly gullies: readonly GullyInfo[]) {
    const fresh = () => gullies.map((g) => g.segments.map(() => [0, 0]));
    this.now = fresh();
    this.built = fresh();
    this.dugNow = fresh();
    this.dugBuilt = fresh();
  }

  /** How deep the hole a lip's floor shape is made with (in steps, 0 until it shows). */
  shapeScour(gully: number, seg: number, side: 0 | 1): number {
    return this.dugBuilt[gully][seg][side];
  }

  /** How deep the hole at a lip's foot is now (0 .. 1). */
  scour(gully: number, seg: number, side: 0 | 1): number {
    return this.dugNow[gully][seg][side];
  }

  /** Whether any hole has been dug in a washout yet (its floor is then a shape of its own). */
  dug(gully: number): boolean {
    return this.dugBuilt[gully].some((s) => s[0] > 0 || s[1] > 0);
  }

  /** Set the hole at a lip's foot straight away (tests, and the test hook). */
  setScour(gully: number, seg: number, side: 0 | 1, scour: number): void {
    this.dugNow[gully][seg][side] = clamp01(scour);
    this.settle(gully, seg);
  }

  /** The rounding a lip's shape is made with (in steps, so colliders aren't remade every frame). */
  shapeRound(gully: number, seg: number, side: 0 | 1): number {
    return this.built[gully][seg][side];
  }

  /** How round a lip is now. */
  round(gully: number, seg: number, side: 0 | 1): number {
    return this.now[gully][seg][side];
  }

  /** Set a lip's rounding straight away (tests, and the test hook). */
  set(gully: number, seg: number, side: 0 | 1, round: number): void {
    this.now[gully][seg][side] = clamp01(round);
    this.settle(gully, seg);
  }

  /**
   * Recovery boards laid from (x0, z0) to (x1, z1), along the way the tyre will drive (v2.47):
   * where the board runs up against a washout's lip, that lip is dug down into a ramp under it
   * and the hole at its foot filled, as a driver does with a shovel before setting boards.
   * Returns whether anything was dug.
   */
  digRamp(x0: number, z0: number, x1: number, z1: number, width: number): boolean {
    const pieces = this.rampPieces(x0, z0, x1, z1, width);
    for (const { gully, seg, side } of pieces) {
      this.now[gully][seg][side] = Math.max(this.now[gully][seg][side], RAMP_ROUND);
      this.dugNow[gully][seg][side] = 0;
      this.settle(gully, seg);
    }
    return pieces.length > 0;
  }

  /**
   * The pieces of lip `digRamp` would dig for a board laid from (x0, z0) to (x1, z1), without
   * digging them (v2.51: the preview shows the boards on the ramp to come).
   */
  rampPieces(x0: number, z0: number, x1: number, z1: number, width: number): RampPiece[] {
    const out: RampPiece[] = [];
    const len = Math.hypot(x1 - x0, z1 - z0) || 1;
    const [ux, uz] = [(x1 - x0) / len, (z1 - z0) / len];
    this.gullies.forEach((g, gi) => {
      const half = g.def.gap / 2;
      // Which way across the washout the board runs: it digs only the lip it climbs.
      const across = -ux * g.dirZ + uz * g.dirX;
      if (Math.abs(across) < 0.3) return;
      const side: 0 | 1 = across < 0 ? 0 : 1;
      const sgn = side === 0 ? -1 : 1;
      const hit = new Set<number>();
      for (let s = 0; s <= len; s += 0.05)
        for (const off of [-width / 2, 0, width / 2]) {
          const x = x0 + ux * s - uz * off;
          const z = z0 + uz * s + ux * off;
          const [along, lat] = washoutLocal(g, x, z);
          // In the gap, or on the climbed lip within the ramp's run of its edge.
          const out = lat * sgn - half;
          if (out < -2 * half || out > RAMP_REACH) continue;
          const k = g.segments.findIndex((seg) => along >= seg.a0 && along < seg.a1);
          if (k >= 0) hit.add(k);
        }
      for (const k of hit)
        if (this.now[gi][k][side] < RAMP_ROUND || this.dugNow[gi][k][side] > 0)
          out.push({ gully: gi, seg: k, side });
    });
    return out;
  }

  register(handle: number, piece: WashoutPiece): void {
    this.pieces.set(handle, piece);
  }

  unregister(handle: number): void {
    this.pieces.delete(handle);
  }

  /** The segment of a washout whose gap (x, z) is in, if any: [gully, segment, lat]. */
  floorAt(x: number, z: number): [number, number, number] | null {
    for (let gi = 0; gi < this.gullies.length; gi++) {
      const g = this.gullies[gi];
      const [along, lat] = washoutLocal(g, x, z);
      if (Math.abs(lat) >= g.def.gap / 2) continue;
      const k = g.segments.findIndex((s) => along >= s.a0 && along < s.a1);
      if (k >= 0) return [gi, k, lat];
    }
    return null;
  }

  /** Segments whose lips need remaking, as [gully, segment], once each. */
  takeDirty(): [number, number][] {
    const out = [...this.dirty].map((k) => k.split(',').map(Number) as [number, number]);
    this.dirty.clear();
    return out;
  }

  /** Segments whose dug floor needs remaking, as [gully, segment], once each. */
  takeFloorDirty(): [number, number][] {
    const out = [...this.floorDirty].map((k) => k.split(',').map(Number) as [number, number]);
    this.floorDirty.clear();
    return out;
  }

  /**
   * A wheel on the collider `handle` at (x, z) for `dt` s, spinning `spin` (0..1) with the car
   * moving at `speed` m/s and the driver's foot at `throttle` (0..1), driving the way (dx, dz)
   * (the car's nose, or its tail in reverse). Does nothing unless the wheel is on a washout's
   * lip, or on the ground in its gap.
   */
  work(
    handle: number,
    x: number,
    z: number,
    dx: number,
    dz: number,
    spin: number,
    speed: number,
    throttle: number,
    dt: number,
  ): void {
    const piece = this.pieces.get(handle);
    let gi: number;
    let k: number;
    let lat: number;
    let side: 0 | 1;
    let onFloor: boolean;
    if (piece && piece.side !== 'floor') {
      gi = piece.gully;
      const g = this.gullies[gi];
      let along: number;
      [along, lat] = washoutLocal(g, x, z);
      k = piece.segs.find((s) => along >= g.segments[s].a0 && along < g.segments[s].a1) ?? piece.segs[0];
      side = piece.side;
      onFloor = false;
      // Only near the edge: further back the lip is just ground.
      if (Math.abs(lat) - g.def.gap / 2 > ROUND_RUN * this.now[gi][k][side] + EDGE_ZONE) return;
    } else {
      const at = piece || handle === this.terrainHandle ? this.floorAt(x, z) : null;
      if (!at) return;
      [gi, k, lat] = at;
      onFloor = true;
      // At the foot of the lip the wheel is driving at (the nearer one if it drives along the
      // washout).
      const g = this.gullies[gi];
      const across = -dx * g.dirZ + dz * g.dirX;
      side = Math.abs(across) > 0.3 ? (across < 0 ? 0 : 1) : lat < 0 ? 0 : 1;
    }
    // Spinning digs the edge back square; so does a wheel held stopped under more than half
    // throttle, which the tyre's slip alone understates against a wall.
    const stalled = Math.abs(speed) < PUSH_SPEED;
    const stopped = Math.abs(speed) < STOPPED_SPEED;
    const digging = Math.max(
      0,
      (spin - SPIN_FROM) / (1 - SPIN_FROM),
      stopped ? (throttle - HARD_THROTTLE) / (1 - HARD_THROTTLE) : 0,
    );
    // Pushing is a light foot: harder than half throttle and the car is driving at it, not nudging.
    const pushing =
      digging === 0 && stalled && throttle > 0 && throttle <= HARD_THROTTLE
        ? PUSH_PER_S * Math.min(1, throttle / PUSH_THROTTLE)
        : 0;
    // Only a wheel up on the lip rolls across its edge.
    const rolling = onFloor ? 0 : ROUND_PER_M * Math.abs(speed) * (1 - Math.min(1, spin));
    const change = rolling + pushing - SHARPEN_PER_S * digging;
    // A wheel spinning at the foot digs the hole; one scrabbling on the edge throws earth into it.
    const dig = DIG_PER_S * digging * (onFloor ? 1 : 0.5);
    if (change === 0 && dig === 0) return;
    // The edge gives way over more than a tyre's width: half as much either side.
    const segs = this.now[gi];
    for (let j = k - 1; j <= k + 1; j++) {
      if (j < 0 || j >= segs.length) continue;
      const share = j === k ? 1 : SPREAD;
      segs[j][side] = clamp01(segs[j][side] + change * share * dt);
      this.dugNow[gi][j][side] = clamp01(this.dugNow[gi][j][side] + dig * share * dt);
      this.settle(gi, j);
    }
  }

  /** Mark the segment's lips or floor for remaking once its wear has moved far enough from its shape. */
  private settle(gully: number, seg: number): void {
    const parts: [number[][][], number[][][], Set<string>, number][] = [
      [this.now, this.built, this.dirty, SHOWS_FROM],
      [this.dugNow, this.dugBuilt, this.floorDirty, HOLE_FROM],
    ];
    for (const [now, built, dirty, from] of parts) {
      let moved = false;
      for (const side of [0, 1] as const) {
        const n = now[gully][seg][side];
        const shown = n < from ? 0 : n;
        const b = built[gully][seg][side];
        if (shown === b) continue;
        // Reaching either end counts too, so a fully worn edge gets its final shape.
        if (Math.abs(shown - b) >= REBUILD_STEP || shown === 0 || shown === 1) {
          built[gully][seg][side] = shown;
          moved = true;
        }
      }
      if (moved) {
        dirty.add(`${gully},${seg}`);
        this.version++;
      }
    }
  }
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}
