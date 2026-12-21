import type RAPIER from '@dimforge/rapier3d-compat';
import {
  boardKindOf,
  boardKinds,
  maxtraxRamp,
  plankTuning as P,
  type BoardDef,
  type BoardKind,
} from '../../data/tools';
import { SurfaceId } from '../../data/surfaces';
import { Groups, groups, type Physics, type Rapier } from '../physics';
import type { Vehicle } from '../vehicle/vehicle';
import { rotate, type Quat } from '../vehicle/math';
import { poseOf, type PosedBody } from '../bodyPose';

export interface PlankPose {
  wheel: number;
  x: number;
  y: number;
  z: number;
  /** Yaw about +y (radians) — plank long axis is local z. */
  yaw: number;
  /** Nose-up pitch (radians). */
  pitch: number;
}

interface BoardSeat {
  x?: number;
  y: number;
  z?: number;
  rotation: Quat;
  press?: (body: RAPIER.RigidBody, vehicle: Vehicle, wheel: number, dt: number) => void;
}
type SeatBoard = (pose: PlankPose, board: BoardDef) => BoardSeat;

export interface PlacedPlank extends PosedBody {
  id: number;
  body: RAPIER.RigidBody;
  kind: BoardKind;
  press?: BoardSeat['press'];
}

/** Height of whatever is under (x, z): terrain, rocks, lips, logs. */
export type GroundProbe = (x: number, z: number, fromY: number) => number;

/**
 * Four recovery boards (v2.40; two planks before): a see-through preview with one board
 * tucked against each tyre, ahead of all four or (`behind`) behind them for backing out, the
 * front pair along the way the front wheels are steered; the player confirms. Placed boards
 * are dynamic unless seated against the ground; pick up within 4 m, recall when >150 m away.
 */
export class PlankKit {
  carried = P.count;
  readonly placed: PlacedPlank[] = [];
  /** Placement preview state. */
  previewing = false;
  /** Lay them behind the tyres (backing out) instead of ahead. */
  behind = false;
  private nextId = 1;

  /** The board this vehicle carries. */
  board(v: Vehicle): BoardDef {
    return boardKinds[boardKindOf(v.tuning.id)];
  }

  /**
   * Where the boards would go right now: one against each tyre while there are boards to
   * lay, front tyres first. Each board runs along its wheel's heading (the front ones steered),
   * its near end where the tread meets the board's top, so the tyre climbs straight onto it.
   */
  previewPoses(v: Vehicle, probe: GroundProbe): PlankPose[] {
    const t = v.tuning;
    const B = this.board(v);
    const q = v.body.rotation();
    const p = v.body.translation();
    const order = t.wheels.map((w, i) => ({ w, i })).sort((a, b) => a.w.z - b.w.z);
    const n = Math.min(order.length, Math.max(0, this.carried));
    // How far ahead of the hub the tread comes down to the board's top.
    const r = t.wheelRadius;
    const reach = Math.sqrt(Math.max(0, 2 * r * B.thickness - B.thickness * B.thickness)) + P.tuckGap;
    const poses: PlankPose[] = [];
    for (let k = 0; k < n; k++) {
      const { w, i } = order[k];
      const steer = v.wheels[i]?.steer ?? 0;
      const sign = this.behind ? -1 : 1;
      // The wheel's own forward, in the body frame (steer turns it about +y), then the world's.
      const f = rotate(q, Math.sin(steer) * sign, 0, -Math.cos(steer) * sign);
      const fl = Math.hypot(f.x, f.z) || 1;
      const dx = f.x / fl;
      const dz = f.z / fl;
      const hub = rotate(q, w.x, 0, w.z);
      const startX = p.x + hub.x + dx * reach;
      const startZ = p.z + hub.z + dz * reach;
      const cx = startX + (dx * B.length) / 2;
      const cz = startZ + (dz * B.length) / 2;
      const top = p.y + 2;
      const y0 = probe(startX, startZ, top);
      const y1 = probe(startX + dx * B.length, startZ + dz * B.length, top);
      const ym = probe(cx, cz, top);
      // Rest on the higher supports; the middle only matters if it sticks up.
      const ends = Math.max(y0, y1);
      const y = Math.max((y0 + y1) / 2, ym, ends - 0.25) + B.thickness / 2 + 0.03;
      const pitch = Math.atan2(y1 - y0, B.length);
      poses.push({ wheel: i, x: cx, y, z: cz, yaw: Math.atan2(dx, dz), pitch });
    }
    return poses;
  }

  /** Ahead of the tyres or behind them. */
  setBehind(behind: boolean): void {
    this.behind = behind;
  }

  /** Drop the boards at the preview poses. */
  place(v: Vehicle, physics: Physics, probe: GroundProbe, seat?: SeatBoard): boolean {
    if (this.carried <= 0) return false;
    const poses = this.previewPoses(v, probe);
    const kind = boardKindOf(v.tuning.id);
    for (const pose of poses) {
      const seated = seat?.(pose, boardKinds[kind]);
      const body = createPlankBody(physics, pose, boardKinds[kind], seated);
      this.placed.push({ id: this.nextId++, body, kind, press: seated?.press, ...poseOf(body) });
      this.carried--;
    }
    this.previewing = false;
    return true;
  }

  /** After the wheels have found this step's contacts, before the world advances. */
  pressBoards(v: Vehicle, dt: number): void {
    const c = v.controller;
    for (let i = 0; i < v.wheels.length; i++) {
      if (!c.wheelIsInContact(i)) continue;
      const body = c.wheelGroundObject(i)?.parent();
      if (!body?.isKinematic()) continue;
      const board = this.placed.find((pl) => pl.body === body);
      board?.press?.(body, v, i, dt);
    }
  }

  /** Placed planks within pick-up range of the vehicle. */
  inReach(v: Vehicle): PlacedPlank[] {
    const p = v.body.translation();
    return this.placed.filter((pl) => {
      const b = pl.body.translation();
      return Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z) < P.pickupRange + boardKinds[pl.kind].length / 2;
    });
  }

  pickUp(v: Vehicle, physics: Physics): number {
    const near = this.inReach(v);
    for (const pl of near) this.remove(pl, physics);
    this.carried += near.length;
    return near.length;
  }

  /** True when every placed plank is far enough away to recall. */
  canRecall(v: Vehicle): boolean {
    if (this.placed.length === 0) return false;
    const p = v.body.translation();
    return this.placed.every((pl) => {
      const b = pl.body.translation();
      return Math.hypot(b.x - p.x, b.z - p.z) > P.recallDistance;
    });
  }

  /** Bring every board back to the vehicle. */
  recall(physics: Physics): void {
    for (const pl of [...this.placed]) this.remove(pl, physics);
    this.carried = P.count;
    this.previewing = false;
  }

  private remove(pl: PlacedPlank, physics: Physics): void {
    const i = this.placed.indexOf(pl);
    if (i >= 0) this.placed.splice(i, 1);
    physics.colliderSurface.delete(pl.body.collider(0).handle);
    physics.world.removeRigidBody(pl.body);
  }
}

/** Match the thin entry ramps at both ends, including other players’ boards. */
export function boardCollider(R: Rapier, B: BoardDef): RAPIER.ColliderDesc {
  const w = B.colliderWidth / 2,
    h = B.thickness / 2,
    l = B.length / 2;
  if (B !== boardKinds.maxtrax) return R.ColliderDesc.cuboid(w, h, l);
  const vertices: number[] = [];
  for (const x of [-w, w])
    for (const end of [-1, 1])
      vertices.push(x, -h, end * l, x, maxtraxRamp.height - h, end * l, x, h, end * (l - maxtraxRamp.length));
  return R.ColliderDesc.convexHull(Float32Array.from(vertices))!;
}

export function createPlankBody(
  physics: Physics,
  pose: PlankPose,
  B: BoardDef,
  seated?: BoardSeat,
): RAPIER.RigidBody {
  const R = physics.R;
  const cy = Math.cos(pose.yaw / 2);
  const sy = Math.sin(pose.yaw / 2);
  const cp = Math.cos(-pose.pitch / 2);
  const sp = Math.sin(-pose.pitch / 2);
  // yaw about y, then pitch about local x.
  const q = { w: cy * cp, x: cy * sp, y: sy * cp, z: -sy * sp };

  const body = physics.world.createRigidBody(
    seated
      ? (seated.press ? R.RigidBodyDesc.kinematicPositionBased() : R.RigidBodyDesc.fixed())
          .setTranslation(seated.x ?? pose.x, seated.y, seated.z ?? pose.z)
          .setRotation(seated.rotation)
      : R.RigidBodyDesc.dynamic()
          .setTranslation(pose.x, pose.y + 0.05, pose.z)
          .setRotation(q)
          .setLinearDamping(0.3)
          .setAngularDamping(0.8)
          .setCcdEnabled(true),
  );
  const c = physics.world.createCollider(
    boardCollider(R, B)
      .setMass(B.mass)
      .setFriction(B.friction)
      .setCollisionGroups(groups(Groups.DYNAMIC, 0xffff)),
    body,
  );
  physics.colliderSurface.set(c.handle, SurfaceId.Board);
  return body;
}
