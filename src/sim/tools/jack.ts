import type RAPIER from '@dimforge/rapier3d-compat';
import { jackTuning as J } from '../../data/tools';
import type { Vehicle } from '../vehicle/vehicle';
import { Groups, groups } from '../physics';
import { headingOf, headingToYaw, rotate, slerp, yawQuat, type Quat, type Vec3 } from '../vehicle/math';

export type JackState = 'idle' | 'available' | 'righting';

/** Does the car's body, at this pose, run into the ground, a wall or a rock? */
export type PoseBlocked = (pos: Vec3, rot: Quat) => boolean;

/**
 * Whether car `v`'s body, set at `pos` turned by `rot`, would sit in the ground, a wall,
 * a rock or another solid thing in `world` (its own body aside).
 */
export function bodyBlockedIn(world: RAPIER.World, R: typeof RAPIER, v: Vehicle): PoseBlocked {
  const filter = groups(Groups.VEHICLE, Groups.TERRAIN | Groups.STATIC | Groups.WALL | Groups.DYNAMIC);
  const c: Vec3 = { x: 0, y: 0, z: 0 };
  return (pos, rot) => {
    for (const b of v.tuning.bodyBoxes) {
      rotate(rot, b.cx, b.cy, b.cz, c);
      // A little smaller than the body, so resting on the ground is not counted.
      const shape = new R.Cuboid(
        Math.max(0.01, b.hx - 0.05),
        Math.max(0.01, b.hy - 0.05),
        Math.max(0.01, b.hz - 0.05),
      );
      const hit = world.intersectionWithShape(
        { x: pos.x + c.x, y: pos.y + c.y, z: pos.z + c.z },
        rot,
        shape,
        undefined,
        filter,
        undefined,
        v.body,
      );
      if (hit) return true;
    }
    return false;
  };
}

/**
 * Where the jack may set the car down, tried in order: beside where it lay on the roof's
 * side (the usual roll), on the spot, then further out, the other side, and along the
 * line it pointed (m; `side` along where the roof points, `along` along the nose).
 */
const LANDINGS: readonly { side: number; along: number }[] = [
  { side: 1, along: 0 },
  { side: 0, along: 0 },
  { side: 2, along: 0 },
  { side: -1, along: 0 },
  { side: 0, along: 2 },
  { side: 0, along: -2 },
  { side: 3, along: 0 },
  { side: -2, along: 0 },
  { side: 0, along: 4 },
  { side: 0, along: -4 },
  { side: -3, along: 0 },
  { side: 2, along: 2 },
  { side: 2, along: -2 },
  { side: -2, along: 2 },
  { side: -2, along: -2 },
];

/**
 * Jack (SPEC §7.3): once the car has been tipped past 60° and nearly still for 2 s,
 * holding J for 1.5 s plays a short animation that sets it back on its wheels beside
 * where it lay: on ground level enough for its wheels and clear of walls and rocks
 * (from Over the Cape v2.61), so righting it in a rut does not set it down inside the bank.
 */
export class Jack {
  state: JackState = 'idle';
  /** Seconds tipped and still. */
  waitTime = 0;
  /** Seconds J has been held (0..holdTime). */
  holdTime = 0;
  private anim = 0;
  private readonly fromPos: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly toPos: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly fromRot: Quat = { x: 0, y: 0, z: 0, w: 1 };
  private toRot: Quat = { x: 0, y: 0, z: 0, w: 1 };
  private readonly tmpQ: Quat = { x: 0, y: 0, z: 0, w: 1 };
  private readonly tmpV: Vec3 = { x: 0, y: 0, z: 0 };

  get holdProgress(): number {
    return Math.min(1, this.holdTime / J.holdTime);
  }

  /** Called every step before physics. `groundAt` gives terrain height. */
  step(
    v: Vehicle,
    holding: boolean,
    dt: number,
    R: typeof RAPIER,
    groundAt: (x: number, z: number) => number,
    blocked?: PoseBlocked,
  ): void {
    if (this.state === 'righting') {
      this.anim += dt;
      const t = Math.min(1, this.anim / J.animTime);
      const e = t * t * (3 - 2 * t);
      // Lift up, then settle down.
      const lift = Math.sin(Math.PI * e) * 0.8;
      v.body.setNextKinematicTranslation({
        x: this.fromPos.x + (this.toPos.x - this.fromPos.x) * e,
        y: this.fromPos.y + (this.toPos.y - this.fromPos.y) * e + lift,
        z: this.fromPos.z + (this.toPos.z - this.fromPos.z) * e,
      });
      v.body.setNextKinematicRotation(slerp(this.fromRot, this.toRot, e, this.tmpQ));
      if (t >= 1) {
        v.body.setBodyType(R.RigidBodyType.Dynamic, true);
        v.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        v.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        this.state = 'idle';
        this.waitTime = 0;
        this.holdTime = 0;
      }
      return;
    }
    const lv = v.body.linvel();
    const still = Math.hypot(lv.x, lv.y, lv.z) < J.stillSpeed;
    if (v.tiltDeg() > J.tiltDeg && still) this.waitTime += dt;
    else this.waitTime = 0;
    this.state = this.waitTime >= J.waitTime ? 'available' : 'idle';
    if (this.state !== 'available') {
      this.holdTime = 0;
      return;
    }
    this.holdTime = holding ? this.holdTime + dt : 0;
    if (this.holdTime >= J.holdTime) this.begin(v, R, groundAt, blocked);
  }

  private begin(
    v: Vehicle,
    R: typeof RAPIER,
    groundAt: (x: number, z: number) => number,
    blocked?: PoseBlocked,
  ): void {
    const p = v.body.translation();
    const q = v.body.rotation();
    this.fromPos.x = p.x;
    this.fromPos.y = p.y;
    this.fromPos.z = p.z;
    this.fromRot.x = q.x;
    this.fromRot.y = q.y;
    this.fromRot.z = q.z;
    this.fromRot.w = q.w;
    // Keep the heading the nose points along (or along the roof if it points straight up).
    const f = rotate(q, 0, 0, -1);
    const u = rotate(q, 0, 1, 0);
    const heading = Math.hypot(f.x, f.z) > 0.2 ? headingOf(f.x, f.z) : headingOf(-u.x, -u.z);
    this.toRot = yawQuat(headingToYaw(heading));
    // Roll back towards where the roof points, i.e. onto the wheels beside it.
    const ul = Math.hypot(u.x, u.z);
    const sideX = ul > 1e-3 ? u.x / ul : Math.cos((heading * Math.PI) / 180);
    const sideZ = ul > 1e-3 ? u.z / ul : Math.sin((heading * Math.PI) / 180);
    const nose = rotate(this.toRot, 0, 0, -1);
    // The first spot that is level enough and clear; or else the levellest clear one; or
    // else, with nowhere clear, the one that needs the least lift out of what it touches.
    type Spot = { x: number; y: number; z: number; spread: number };
    let to: Spot | null = null;
    const stuck: Spot[] = [];
    for (const l of LANDINGS) {
      const side = l.side * J.sideOffset;
      const x = p.x + sideX * side + nose.x * l.along;
      const z = p.z + sideZ * side + nose.z * l.along;
      const spot = this.settle(v, x, z, groundAt);
      if (blocked?.(spot, this.toRot)) {
        stuck.push(spot);
        continue;
      }
      if (!to || spot.spread < to.spread) to = spot;
      if (spot.spread <= J.maxSpread) break;
    }
    for (let lift = 0.25; !to; lift += 0.25) {
      for (const spot of stuck) spot.y += 0.25;
      const clear = stuck.filter((spot) => lift >= J.maxLift || !blocked!(spot, this.toRot));
      for (const spot of clear) if (!to || spot.spread < to.spread) to = spot;
    }
    this.toPos.x = to.x;
    this.toPos.y = to.y;
    this.toPos.z = to.z;
    this.anim = 0;
    this.state = 'righting';
    v.body.setBodyType(R.RigidBodyType.KinematicPositionBased, true);
  }

  /**
   * The car level at heading `toRot` over (x, z): high enough that no wheel and no part of
   * the body's underside sits in the ground, with how far the ground under its wheels rises
   * and falls (m).
   */
  private settle(
    v: Vehicle,
    x: number,
    z: number,
    groundAt: (x: number, z: number) => number,
  ): { x: number; y: number; z: number; spread: number } {
    const t = v.tuning;
    let y = groundAt(x, z) + t.wheelRadius + 0.25;
    let low = Infinity;
    let high = -Infinity;
    const w = this.tmpV;
    for (const wheel of t.wheels) {
      rotate(this.toRot, wheel.x, 0, wheel.z, w);
      const g = groundAt(x + w.x, z + w.z);
      low = Math.min(low, g);
      high = Math.max(high, g);
      y = Math.max(y, g + t.wheelRadius + 0.25);
    }
    for (const b of t.bodyBoxes)
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          rotate(this.toRot, b.cx + sx * b.hx, 0, b.cz + sz * b.hz, w);
          y = Math.max(y, groundAt(x + w.x, z + w.z) - (b.cy - b.hy) + 0.1);
        }
    return { x, y, z, spread: high - low };
  }
}
