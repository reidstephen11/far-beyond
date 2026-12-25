import { winchTuning as W } from '../../data/tools';
import type { Vehicle } from '../vehicle/vehicle';
import { v3, type Vec3 } from '../vehicle/math';
import { anchorPoint, type Anchor } from './anchors';
import type { RopeRoute } from './ropeRoute';

/**
 * Front winch (SPEC §7.1): 30 m cable, winch in/out at ~1 m/s, and when taut a
 * spring-damper pull capped at 1.5× vehicle weight. Works with the engine off.
 * Dynamic anchors (the Fallen Tree) get the opposite pull. With a `route` the rope bends
 * round what is in its way, and pulls along its first and last runs.
 */
export class Winch {
  anchor: Anchor | null = null;
  /** Paid-out cable length (m). */
  length = 0;
  /** Current pull (N). */
  tension = 0;
  /** -1 paying out, 0 idle, 1 reeling in. */
  motor = 0;
  readonly mount = v3();
  readonly anchorPos = v3();
  /** Snatch block at a fixed anchor, with the rope returned to a front chassis point. */
  doubleLine = false;
  readonly returnMount = v3();
  /** Bends a single line round the ground, rocks and trees. Without it the rope is straight. */
  route: RopeRoute | null = null;
  /** A hook set in a rock or a bank is raised this far to stand clear of it (m). */
  private lift = 0;
  /** Why the last attach failed. */
  refused: 'reach' | 'blocked' | null = null;

  get treeProtector(): boolean {
    return this.anchor?.kind === 'tree';
  }

  private updateMounts(v: Vehicle): void {
    const m = v.tuning.winchMount;
    v.localToWorld(m.x, m.y, m.z, this.mount);
    v.localToWorld(m.x + 0.35, m.y, m.z + 0.1, this.returnMount);
  }

  /** The strap's working end stands clear of the trunk; hardware never sits inside it. */
  private updateAnchor(a: Anchor): void {
    anchorPoint(a, this.anchorPos);
    this.anchorPos.y += this.lift;
    if (a.kind === 'tree') {
      const dx = this.mount.x - this.anchorPos.x;
      const dz = this.mount.z - this.anchorPos.z;
      const d = Math.hypot(dx, dz) || 1;
      this.anchorPos.x += (dx / d) * (a.radius + 0.18);
      this.anchorPos.z += (dz / d) * (a.radius + 0.18);
    }
  }

  get attached(): boolean {
    return this.anchor !== null;
  }

  attach(v: Vehicle, a: Anchor): boolean {
    if (this.doubleLine && a.kind !== 'tree' && a.kind !== 'rock') return false;
    const lifted = this.lift;
    this.updateMounts(v);
    this.lift = 0;
    this.updateAnchor(a);
    if (this.route && !a.body) {
      this.lift = this.route.liftFor(this.anchorPos);
      this.anchorPos.y += this.lift;
    }
    const d =
      dist(this.mount, this.anchorPos) + (this.doubleLine ? dist(this.returnMount, this.anchorPos) : 0);
    this.refused = d > W.cableLength - W.slackOnAttach ? 'reach' : null;
    let path = d;
    if (!this.refused && this.route && !this.doubleLine) {
      const laid = this.route.lay(this.mount, this.anchorPos, W.cableLength - W.slackOnAttach);
      if (laid === 'laid') path = this.route.length;
      else this.refused = laid;
    }
    if (this.refused) {
      // A line that is already hooked up stays as it was.
      this.lift = lifted;
      return false;
    }
    this.anchor = a;
    this.length = Math.min(W.cableLength, path + W.slackOnAttach);
    this.tension = 0;
    return true;
  }

  detach(): void {
    this.anchor = null;
    this.tension = 0;
    this.motor = 0;
  }

  /** Apply cable forces for one step (before the physics world steps). */
  step(v: Vehicle, winchIn: boolean, winchOut: boolean, dt: number): void {
    const a = this.anchor;
    if (!a) return;
    const t = v.tuning;
    this.updateMounts(v);
    this.updateAnchor(a);
    const route = this.doubleLine ? null : this.route;
    // Laid out afresh, the longer way round comes off the drum without a jerk.
    if (route) this.length += route.follow(this.mount, this.anchorPos);
    const ahead = route ? route.pullFrom('winch') : this.anchorPos;
    const behind = route ? route.pullFrom('anchor') : this.mount;
    const dx = ahead.x - this.mount.x;
    const dy = ahead.y - this.mount.y;
    const dz = ahead.z - this.mount.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const b = dist(behind, this.anchorPos) || 1;
    const ax = (this.anchorPos.x - behind.x) / b;
    const ay = (this.anchorPos.y - behind.y) / b;
    const az = (this.anchorPos.z - behind.z) / b;
    const back = this.doubleLine ? dist(this.returnMount, this.anchorPos) : 0;
    const path = route ? route.length : d + back;
    if (path > W.cableLength + 3) {
      // Teleported away or something went badly wrong: let go.
      this.detach();
      return;
    }
    const fmax = W.maxForceFactor * t.mass * 9.81;
    this.motor = winchIn ? 1 : winchOut ? -1 : 0;
    // The motor can't reel in against a full-load pull (it stalls), but can always pay out.
    if (this.motor > 0 && this.tension < fmax * (this.doubleLine ? 2 : 1) * 0.98) this.length -= W.speed * dt;
    if (this.motor < 0) this.length += W.speed * dt;
    this.length = Math.max(W.minLength * (this.doubleLine ? 2 : 1), Math.min(W.cableLength, this.length));

    const stretch = path - this.length;
    if (stretch <= 0 || d < 1e-3) {
      this.tension = 0;
      return;
    }
    const nx = dx / d;
    const ny = dy / d;
    const nz = dz / d;
    const vm = v.body.velocityAtPoint(this.mount);
    const va = a.body ? a.body.velocityAtPoint(this.anchorPos) : { x: 0, y: 0, z: 0 };
    // Rate the cable is being stretched.
    let rate = va.x * ax + va.y * ay + va.z * az - (vm.x * nx + vm.y * ny + vm.z * nz);
    const rx = (this.anchorPos.x - this.returnMount.x) / (back || 1);
    const ry = (this.anchorPos.y - this.returnMount.y) / (back || 1);
    const rz = (this.anchorPos.z - this.returnMount.z) / (back || 1);
    if (this.doubleLine) {
      const vr = v.body.velocityAtPoint(this.returnMount);
      rate += (va.x - vr.x) * rx + (va.y - vr.y) * ry + (va.z - vr.z) * rz;
    }
    let f = W.stiffness * stretch + W.damping * rate;
    f = Math.max(0, Math.min(fmax, f));
    this.tension = f * (this.doubleLine ? 2 : 1);
    const imp = f * dt;
    v.body.applyImpulseAtPoint({ x: nx * imp, y: ny * imp, z: nz * imp }, this.mount, true);
    if (this.doubleLine)
      v.body.applyImpulseAtPoint({ x: rx * imp, y: ry * imp, z: rz * imp }, this.returnMount, true);
    if (a.body)
      a.body.applyImpulseAtPoint({ x: -ax * imp, y: -ay * imp, z: -az * imp }, this.anchorPos, true);
  }

  /** The rope's bends in order from the winch to the anchor (none when it runs straight). */
  get bends(): readonly Vec3[] {
    return this.anchor && !this.doubleLine ? (this.route?.bends ?? []) : [];
  }

  /** Distance from the winch mount to the anchor along the rope (m). */
  distance(): number {
    if (!this.anchor) return 0;
    return this.route && !this.doubleLine ? this.route.length : dist(this.mount, this.anchorPos);
  }
}

function dist(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}
