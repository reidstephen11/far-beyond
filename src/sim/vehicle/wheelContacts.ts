import type RAPIER from '@dimforge/rapier3d-compat';
import type { VehicleTuning } from '../../data/vehicle';
import type { Physics } from '../physics';
import { dot, rotate, v3 } from './math';

/**
 * Ground just ahead of (or behind) a tyre standing more than this many tyre radii above the
 * ground under it is a wall the tyre meets, not ground it rolls up onto (v2.01): the far
 * edge of a hole the wheel has dropped into. Measured from the tyre's bottom where it is
 * now, which the footprint already lifts onto a ledge it is climbing, so the CREB's ledges
 * (about a radius and a quarter, on climbs of up to 30°) stay climbable.
 */
export const WALL_STEP = 1.5;
/**
 * The same for a tyre hanging free, with nothing under it (v2.01): a wheel that has dropped
 * into a hole. The suspension only lets it hang so far, so the hole's far edge stands about
 * a radius above it; a real tyre would sit far lower and meet a wall. A tyre climbing a ledge
 * keeps its footing on the footprint, so this never applies to it.
 */
export const WALL_STEP_HANGING = 0.3;
/**
 * And for that hanging tyre the ground ahead must stand this many radii above the ground
 * under the hub, where the tyre would come to rest (v2.01): a hole's floor, far below its edge.
 * A wheel lifted off the ground over a log or a ledge has ground about level with the log's
 * or ledge's foot under it, so the log or ledge ahead is no wall.
 */
export const WALL_FLOOR_STEP = 2;
/** Walls are only looked for at a crawl, below this speed (m/s), so a wheel in the air off a bump at speed never meets one. */
export const WALL_SPEED = 3;
/**
 * A tyre standing on its footprint only loses it to a drop under the hub when the ground
 * there is more than this many tyre radii beyond the suspension's reach. A hanging
 * tyre still needs ground within reach. Without the gap, ground under the hub right at the
 * reach's edge (a tyre resting on a boulder's shoulder) flipped the wheel between resting
 * and hanging every other step as the body rose and settled a millimetre or two.
 */
export const DROP_MARGIN = 0.05;
/**
 * A tyre keeps the foothold it stands on until the wheel has moved this far (m). A few rays can't
 * see all of a tyre: on the edge of a rock, a truck rocking by a millimetre lost the foothold and
 * found it again, and each time the suspension jumped, which rocked the truck. The wheel then
 * bounced for as long as the truck stood there. Rolling on, it finds new footholds as always.
 */
export const HOLD_DISTANCE = 0.05;
/**
 * Within this distance (m) the wheel is as good as still, and another part of the tyre must stand
 * HOLD_BETTER higher (m) to take over. Beyond it the held foothold only counts where the rest of the
 * tyre would drop by more than HOLD_DROP (m), so a wheel rolling over even ground is left alone.
 */
const HOLD_STILL = 0.01;
const HOLD_BETTER = 0.01;
const HOLD_DROP = 0.02;
/** The sides of a tyre a wall can stand on (bits). */
export const WallSide = { Ahead: 1, Behind: 2, Right: 4, Left: 8 } as const;

/** The wall check's rays start this far above the wheel's mounting point (m). */
const WALL_LIFT = 1.2;

/** Along the tread in radii, shared with recovery board placement. */
export const treadSamples = [0, -0.25, 0.25, -0.5, 0.5, -0.75, 0.75, -0.95, 0.95] as const;

/**
 * Samples the round tyre footprint so a downward ray finds logs before the hub reaches them,
 * and looks along it for a wall: the far edge of a hole a wheel has dropped into (v2.01).
 */
export class WheelContacts {
  /**
   * Per wheel, the sides of the tyre with a wall (bits of `WallSide`; 0 none). Set by
   * `update`; the vehicle stops that corner moving into each.
   */
  readonly walls = new Int8Array(4);
  /** Per wheel: the rolling direction's sine and cosine about +y (the steering angle), for the wall's push. */
  readonly steerSin = new Float32Array(4);
  readonly steerCos = new Float32Array(4);
  /** Per wheel, this step: how far the ground at the tyre's edges stands above its bottom (m; for tests and tuning). */
  readonly wallRise = new Float32Array(4);
  /** Per wheel, this step: how far the ground at the tyre's edges stands above the ground under its hub (m). */
  readonly wallFloor = new Float32Array(4);
  /**
   * Per wheel, the suspension length at which the tyre would rest on whatever is under any part of it
   * (Infinity: nothing). A wheel whose hub is over a drop carries no load, even with a rock under the
   * rest of the tyre. It must still be drawn on that rock, not sinking through it and popping back up
   * when the hub finds ground again.
   */
  readonly touch = [Infinity, Infinity, Infinity, Infinity];
  private readonly ray: RAPIER.Ray;
  private readonly local = v3();
  private readonly samples: { offset: number; rise: number }[];
  /** Per wheel, the foothold it stands on, and where the wheel was when it found it (world). */
  private readonly holds = Array.from({ length: 4 }, () => ({
    on: false,
    x: 0,
    y: 0,
    z: 0,
    fromX: 0,
    fromZ: 0,
  }));
  private readonly mount = v3();
  private readonly toHold = v3();
  private readonly foot = v3();
  /** Where the wall check looks: each side of the tyre, along its rolling direction or its axle, and how far out (m). */
  private readonly wallSamples: { side: number; along: number; across: number }[];

  constructor(
    private readonly physics: Physics,
    private readonly tuning: VehicleTuning,
  ) {
    this.ray = new physics.R.Ray(v3(), v3());
    const r = tuning.wheelRadius;
    const out = tuning.wheelWidth / 2 + 0.12;
    this.wallSamples = [
      { side: WallSide.Ahead, along: r * 0.9, across: 0 },
      { side: WallSide.Behind, along: -r * 0.9, across: 0 },
      { side: WallSide.Right, along: 0, across: out },
      { side: WallSide.Left, along: 0, across: -out },
    ];
    this.samples = treadSamples.map((fraction) => ({
      offset: r * fraction,
      rise: r * (1 - Math.sqrt(1 - fraction * fraction)),
    }));
  }

  update(
    body: RAPIER.RigidBody,
    controller: RAPIER.DynamicRayCastVehicleController,
    filter: number,
    wheelX: readonly number[],
    /** Look for walls this step (a crawl, with the car on its other wheels). */
    lookForWalls = false,
    /** Which wheels touched the ground last step. */
    grounded: readonly boolean[] = [],
  ): void {
    const t = this.tuning;
    const p = body.translation();
    const q = body.rotation();
    rotate(q, 0, -1, 0, this.ray.dir);
    this.walls.fill(0);
    this.wallRise.fill(0);
    this.wallFloor.fill(0);
    for (let i = 0; i < t.wheels.length; i++) {
      const w = t.wheels[i];
      const steer = controller.wheelSteering(i) ?? 0;
      // The probe can stay on the authored wheel line while that line is inside the
      // cambered tyre's tread. Only move it when the rolling beam pulls the tread away.
      // This avoids shifting a tuned rock/pothole contact by a few millimetres each step.
      const halfTread = t.wheelWidth / 2;
      const contactX = Math.max(wheelX[i] - halfTread, Math.min(wheelX[i] + halfTread, w.x));
      // Along the wheel's rolling direction: (0, 0, 1) turned by the steering angle about +y.
      const sx = Math.sin(steer);
      const sz = Math.cos(steer);
      this.steerSin[i] = sx;
      this.steerCos[i] = sz;
      let bestLength = Infinity;
      let offset = 0;
      let rise = 0;
      // How far below the hub's mounting point a near-vertical face is, if one is there.
      let steep = 0;
      const reach = (controller.wheelSuspensionRestLength(i) ?? t.suspensionRestLength) + t.wheelRadius;
      // The wall check measures from where the tyre is now: hanging in a hole, or lifted by
      // the footprint onto the ledge it is climbing.
      const wallFrom = controller.wheelSuspensionLength(i) ?? t.suspensionRestLength;
      const wallStep = (grounded[i] === false ? WALL_STEP_HANGING : WALL_STEP) * t.wheelRadius;
      // The hub's own ray looks a little further for a standing tyre (DROP_MARGIN).
      const hubReach = reach + (grounded[i] === false ? 0 : DROP_MARGIN * t.wheelRadius);
      const mount = rotate(q, contactX, w.y, w.z, this.mount);
      mount.x += p.x;
      mount.y += p.y;
      mount.z += p.z;
      let across = 0;
      const foot = this.foot;
      const hold = this.holds[i];
      // The suspension length on the held foothold, and where on the tyre that is.
      let held = Infinity;
      let heldAlong = 0;
      let heldAcross = 0;
      let heldRise = 0;
      let moved = 0;
      if (hold.on) {
        // Where the foothold is under the tyre now, along its rolling direction and across it.
        const h = this.toHold;
        h.x = hold.x - mount.x;
        h.y = hold.y - mount.y;
        h.z = hold.z - mount.z;
        const along = dot(h, rotate(q, sx, 0, sz, this.local));
        const aside = dot(h, rotate(q, sz, 0, -sx, this.local));
        const share = along / t.wheelRadius;
        moved = Math.hypot(mount.x - hold.fromX, mount.z - hold.fromZ);
        if (
          grounded[i] !== false &&
          moved < HOLD_DISTANCE &&
          Math.abs(share) <= 0.97 &&
          Math.abs(aside) < HOLD_DISTANCE
        ) {
          const up = t.wheelRadius * (1 - Math.sqrt(1 - share * share));
          rotate(
            q,
            contactX + sx * along + sz * aside,
            w.y + up,
            w.z + sz * along - sx * aside,
            this.ray.origin,
          );
          this.ray.origin.x += p.x;
          this.ray.origin.y += p.y;
          this.ray.origin.z += p.z;
          const hit = this.physics.world.castRayAndGetNormal(
            this.ray,
            reach,
            true,
            this.physics.R.QueryFilterFlags.EXCLUDE_SENSORS,
            filter,
            undefined,
            body,
          );
          if (hit && dot(hit.normal, this.ray.dir) <= -0.65) {
            held = hit.timeOfImpact - t.wheelRadius;
            heldAlong = along;
            heldAcross = aside;
            heldRise = up;
          }
        }
      }
      let touch = held;
      let overDrop = false;
      for (const sample of this.samples) {
        rotate(
          q,
          contactX + sx * sample.offset,
          w.y + sample.rise,
          w.z + sz * sample.offset,
          this.ray.origin,
        );
        this.ray.origin.x += p.x;
        this.ray.origin.y += p.y;
        this.ray.origin.z += p.z;
        const hit = this.physics.world.castRayAndGetNormal(
          this.ray,
          sample.offset === 0 ? hubReach : reach,
          true,
          this.physics.R.QueryFilterFlags.EXCLUDE_SENSORS,
          filter,
          undefined,
          body,
        );
        // Extend a grounded wheel's contact patch; a hub over a deep drop must still
        // lose support rather than reaching sideways across the void to the far lip.
        if (sample.offset === 0 && !hit) overDrop = true;
        // Ground under the hub just beyond reach is no drop, but it carries nothing either.
        if (hit && hit.timeOfImpact > reach) continue;
        // Near-vertical faces belong to the solid bump stops, not suspension support.
        if (!hit || dot(hit.normal, this.ray.dir) > -0.65) {
          if (hit && sample.offset === 0) steep = hit.timeOfImpact;
          continue;
        }
        const length = hit.timeOfImpact - t.wheelRadius;
        touch = Math.min(touch, length);
        if (overDrop) continue;
        if (length < bestLength - 0.001) {
          bestLength = length;
          offset = sample.offset;
          rise = sample.rise;
          foot.x = this.ray.origin.x + this.ray.dir.x * hit.timeOfImpact;
          foot.y = this.ray.origin.y + this.ray.dir.y * hit.timeOfImpact;
          foot.z = this.ray.origin.z + this.ray.dir.z * hit.timeOfImpact;
        }
      }
      if (held < bestLength + (moved < HOLD_STILL ? HOLD_BETTER : -HOLD_DROP)) {
        offset = heldAlong;
        across = heldAcross;
        rise = heldRise;
      } else {
        hold.on = bestLength < Infinity;
        hold.x = foot.x;
        hold.y = foot.y;
        hold.z = foot.z;
        hold.fromX = mount.x;
        hold.fromZ = mount.z;
      }
      // A wheel hanging beside such a face doesn't land on it. It used to be thrown off it at several
      // times the truck's weight, then swing back, over and over. Leave the tyre just short of it.
      const clear = steep - 0.001 - (reach - t.wheelRadius);
      if (grounded[i] === false && bestLength === Infinity && clear > 0)
        controller.setWheelRadius(i, Math.min(clear, controller.wheelRadius(i) ?? t.wheelRadius));
      this.touch[i] = touch;
      // The wall check: from well above the wheel, so the rays come down onto the far edge of
      // a hole even when the car has tipped into it and the hub is below that edge. Ground at
      // the tyre's leading edge higher than the tyre's bottom by WALL_STEP radii is a wall.
      // Where the tyre would come to rest: the ground under the hub, found from above too.
      let floor = Infinity;
      if (lookForWalls) {
        rotate(q, contactX, w.y + WALL_LIFT, w.z, this.ray.origin);
        this.ray.origin.x += p.x;
        this.ray.origin.y += p.y;
        this.ray.origin.z += p.z;
        const hit = this.physics.world.castRay(
          this.ray,
          reach + WALL_LIFT + 1.5,
          true,
          this.physics.R.QueryFilterFlags.EXCLUDE_SENSORS,
          filter,
          undefined,
          body,
        );
        floor = hit ? hit.timeOfImpact - WALL_LIFT - t.wheelRadius : reach + 1.5;
      }
      const hanging = grounded[i] === false;
      if (lookForWalls)
        for (const sample of this.wallSamples) {
          // Along the rolling direction (sx, sz), across it along the axle (sz, -sx).
          rotate(
            q,
            contactX + sx * sample.along + sz * sample.across,
            w.y + WALL_LIFT,
            w.z + sz * sample.along - sx * sample.across,
            this.ray.origin,
          );
          this.ray.origin.x += p.x;
          this.ray.origin.y += p.y;
          this.ray.origin.z += p.z;
          const hit = this.physics.world.castRay(
            this.ray,
            reach + WALL_LIFT,
            true,
            this.physics.R.QueryFilterFlags.EXCLUDE_SENSORS,
            filter,
            undefined,
            body,
          );
          if (!hit) continue;
          const ground = hit.timeOfImpact - WALL_LIFT - t.wheelRadius;
          this.wallRise[i] = Math.max(this.wallRise[i], wallFrom - ground);
          this.wallFloor[i] = Math.max(this.wallFloor[i], floor - ground);
          const wall = hanging
            ? wallFrom - ground > wallStep && floor - ground > WALL_FLOOR_STEP * t.wheelRadius
            : wallFrom - ground > wallStep;
          if (wall) this.walls[i] |= sample.side;
        }
      // Walls beside the tyre count only with one ahead of or behind it: the tyre is down in
      // a pothole, not running past a boulder that the bump stops already keep it off.
      if (!(this.walls[i] & (WallSide.Ahead | WallSide.Behind))) this.walls[i] = 0;
      // The profile rise keeps suspension length measured at the hub rather than the sample.
      this.local.x = contactX + sx * offset + sz * across;
      this.local.y = w.y + rise;
      this.local.z = w.z + sz * offset - sx * across;
      controller.setWheelChassisConnectionPointCs(i, this.local);
    }
  }
}
