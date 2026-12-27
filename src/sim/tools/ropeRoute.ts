import type RAPIER from '@dimforge/rapier3d-compat';
import { Groups, groups, type Physics } from '../physics';
import type { Vec3 } from '../vehicle/math';

/** What the rope lies against: the ground, rocks, trees, posts and timber. Not other vehicles. */
const SOLID = groups(Groups.DYNAMIC | Groups.ROPE, Groups.TERRAIN | Groups.STATIC | Groups.ROPE);
/** Room a bend must have (m), and how close a run may come before it counts as touching. */
const CLEAR = 0.035;
const TOUCH = 0.012;
/** The fairlead and the hook may themselves sit against something: this much of each end is free (m). */
const WINCH_GAP = 0.1;
const HOOK_GAP = 0.25;
/** A way round found for one run may add this much at most (m). */
const DETOUR = 0.5;
/** Most bends in one rope, and the furthest one slides in a step (m). */
const MAX_BENDS = 24;
const MAX_SLIDE = 0.12;
/** Which way a bend tries to slide, turned from straight towards the shortest line (rad). */
const SLIDES = [0, 0.7, -0.7, 1.3, -1.3];

interface Bend extends Vec3 {
  /** How far the next slide goes (m). */
  slide: number;
  tries: number;
}

const at = (a: Vec3, b: Vec3, t: number): Vec3 => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  z: a.z + (b.z - a.z) * t,
});
const along = (a: Vec3, d: Vec3, s: number): Vec3 => ({
  x: a.x + d.x * s,
  y: a.y + d.y * s,
  z: a.z + d.z * s,
});
const less = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const gap = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(a.x, a.y, a.z) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};
const bend = (p: Vec3): Bend => ({ ...p, slide: 0.05, tries: 0 });

/**
 * The way a taut winch rope runs from the fairlead to its hook: straight where it can, and
 * bent over the ground and round rocks and trunks where it can't. `lay` finds a way through
 * when the rope is hooked up. After that `follow` keeps the bends as the truck moves: a run
 * that would pass into something catches on the edge it met, and each bend slides towards
 * the shortest line until something stops it, or until the rope is straight there again.
 */
export class RopeRoute {
  /** Bends in order from the winch to the anchor. */
  bends: Bend[] = [];
  private from: Vec3 = { x: 0, y: 0, z: 0 };
  private to: Vec3 = { x: 0, y: 0, z: 0 };
  private lost = 0;
  /** Length put in by ways round found since the last step began (m). */
  private added = 0;
  private readonly clearBall: RAPIER.Ball;
  private readonly touchBall: RAPIER.Ball;

  constructor(private readonly physics: Physics) {
    this.clearBall = new physics.R.Ball(CLEAR);
    this.touchBall = new physics.R.Ball(TOUCH);
  }

  /** Length of the rope along its bends (m). */
  get length(): number {
    return this.measure([this.from, ...this.bends, this.to]);
  }

  /** The point the rope pulls towards from either end. Very short runs look past the bend. */
  pullFrom(end: 'winch' | 'anchor'): Vec3 {
    const nodes: Vec3[] = [this.from, ...this.bends, this.to];
    if (end === 'anchor') nodes.reverse();
    let left = 0.4;
    for (let i = 1; i < nodes.length; i++) {
      const l = gap(nodes[i - 1]!, nodes[i]!);
      if (l >= left) return i === 1 ? nodes[1]! : at(nodes[i - 1]!, nodes[i]!, left / l);
      left -= l;
    }
    return nodes[nodes.length - 1]!;
  }

  /**
   * Find a way from a to b no longer than `most`. If everything tried is blocked, or it is too
   * far, the rope stays as it was.
   */
  lay(a: Vec3, b: Vec3, most = Infinity): 'laid' | 'blocked' | 'reach' {
    const plan = this.plan(a, b, WINCH_GAP, HOOK_GAP, 0);
    if (!plan || plan.length > MAX_BENDS) return 'blocked';
    const { from, to, bends } = this;
    this.from = { ...a };
    this.to = { ...b };
    this.bends = plan.map(bend);
    this.lost = 0;
    for (let i = 0; i < 90; i++) this.tighten();
    if (this.length <= most) return 'laid';
    Object.assign(this, { from, to, bends });
    return 'reach';
  }

  /** How far up a hook must go to stand clear of the ground and rock it is set in (m). */
  liftFor(p: Vec3): number {
    const { R, world } = this.physics;
    const ray = new R.Ray({ x: p.x, y: p.y + 3, z: p.z }, { x: 0, y: -1, z: 0 });
    const land = world.castRay(ray, 3, true, undefined, groups(Groups.DYNAMIC, Groups.TERRAIN));
    const lowest = land ? 3 - land.timeOfImpact + 0.06 : 0;
    for (let lift = lowest; lift < lowest + 2; lift += 0.05)
      if (this.free({ x: p.x, y: p.y + lift, z: p.z })) return lift;
    return 0;
  }

  /** Move the ends. Returns how much longer the rope got by being laid afresh, in part or whole (m). */
  follow(a: Vec3, b: Vec3): number {
    if (gap(a, this.from) + gap(b, this.to) > 0.004)
      for (const p of this.bends) p.slide = Math.max(p.slide, 0.01);
    const oldA = this.from;
    const oldB = this.to;
    const before = this.length;
    this.added = 0;
    this.from = { ...a };
    this.to = { ...b };
    if (!this.catchEdges(oldA, oldB)) {
      // Lost: put down a new line now and then, and otherwise carry on with the old bends.
      if (this.lost++ % 30 === 0 && this.lay(a, b) === 'laid') return Math.max(0, this.length - before);
    } else this.lost = 0;
    this.tighten();
    return this.added;
  }

  /** Add a bend wherever the moved ends took a run into something. */
  private catchEdges(oldA: Vec3, oldB: Vec3): boolean {
    for (let added = 0; added < 6; added++) {
      const nodes: Vec3[] = [this.from, ...this.bends, this.to];
      const last = nodes.length - 2;
      // Only the runs at the ends have moved, or whatever is next to a bend just added.
      let blocked = -1;
      for (let i = 0; i <= last && blocked < 0; i++)
        if (
          (i === 0 || i === last || added > 0) &&
          this.hit(nodes[i]!, nodes[i + 1]!, this.touchBall, i, last) !== null
        )
          blocked = i;
      if (blocked < 0) return true;
      if (this.bends.length >= MAX_BENDS) return false;
      const was0 = blocked === 0 ? oldA : nodes[blocked]!;
      const was1 = blocked === last ? oldB : nodes[blocked + 1]!;
      const p = this.edge(was0, was1, nodes[blocked]!, nodes[blocked + 1]!, blocked, last);
      if (p) {
        this.bends.splice(blocked, 0, bend(p));
        continue;
      }
      // It was already touching: look for a way round for this run alone.
      if (this.lost % 30 !== 0) return false;
      const way = this.plan(
        nodes[blocked]!,
        nodes[blocked + 1]!,
        blocked === 0 ? WINCH_GAP : 0,
        blocked === last ? HOOK_GAP : 0,
        1,
      );
      if (!way?.length || this.bends.length + way.length > MAX_BENDS) return false;
      const more =
        this.measure([nodes[blocked]!, ...way, nodes[blocked + 1]!]) -
        gap(nodes[blocked]!, nodes[blocked + 1]!);
      if (more > DETOUR) return false;
      this.added += more;
      this.bends.splice(blocked, 0, ...way.map(bend));
    }
    return false;
  }

  /** Where a run moving from a0-b0 to a1-b1 first touches something, a little clear of it. */
  private edge(a0: Vec3, b0: Vec3, a1: Vec3, b1: Vec3, i: number, last: number): Vec3 | null {
    if (this.hit(a0, b0, this.touchBall, i, last) !== null) return null;
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 10; k++) {
      const mid = (lo + hi) / 2;
      if (this.hit(at(a0, a1, mid), at(b0, b1, mid), this.touchBall, i, last) === null) lo = mid;
      else hi = mid;
    }
    const a = at(a0, a1, hi);
    const b = at(b0, b1, hi);
    const l = gap(a, b);
    const near = this.hit(a, b, this.touchBall, i, last);
    if (near === null) return null;
    const far =
      l - (this.cast(b, a, this.touchBall, i === last ? HOOK_GAP : 0, i === 0 ? WINCH_GAP : 0) ?? l - near);
    const u = (far > near && far - near < 0.6 ? (near + far) / 2 : near) / l;
    const p = at(at(a0, a1, lo), at(b0, b1, lo), u);
    const out = unit(less(at(a0, b0, u), at(a1, b1, u)));
    for (const push of [0.03, 0.05, 0.015]) {
      const q = along(p, out, push);
      if (this.free(q)) return q;
    }
    return p;
  }

  /** One step of every bend sliding towards the shortest line, and dropping out once it is straight. */
  private tighten(): void {
    for (let i = 0; i < this.bends.length; i++) {
      const p = this.bends[i]!;
      const a: Vec3 = this.bends[i - 1] ?? this.from;
      const b: Vec3 = this.bends[i + 1] ?? this.to;
      const last = this.bends.length;
      const ab = less(b, a);
      const l2 = dot(ab, ab) || 1;
      const t = Math.max(0, Math.min(1, dot(less(p, a), ab) / l2));
      const target = at(a, b, t);
      const d = gap(p, target);
      const crowded = Math.min(gap(p, a), gap(p, b)) < 0.1;
      if (
        (d < 0.02 || crowded || t === 0 || t === 1) &&
        this.hit(a, b, this.touchBall, i, last - 1) === null
      ) {
        this.bends.splice(i--, 1);
        continue;
      }
      if (p.slide < 0.002 || d < 0.002) continue;
      const towards = unit(less(target, p));
      const side = cross(unit(ab), towards);
      const angle = SLIDES[p.tries % SLIDES.length]!;
      const step = Math.min(p.slide, d);
      const q = along(along(p, towards, step * Math.cos(angle)), side, step * Math.sin(angle));
      if (
        gap(a, q) + gap(q, b) < gap(a, p) + gap(p, b) &&
        this.hit(a, q, this.clearBall, i, last) === null &&
        this.hit(q, b, this.clearBall, i + 1, last) === null &&
        this.free(q)
      ) {
        p.x = q.x;
        p.y = q.y;
        p.z = q.z;
        p.slide = Math.min(MAX_SLIDE, p.slide * 1.5);
        p.tries = 0;
      } else if (++p.tries % SLIDES.length === 0) p.slide /= 2;
    }
  }

  /**
   * Distance along run `i` (of 0 to `last`) to the first thing in its way, or null. The first
   * run starts at the winch and the last ends at the anchor.
   */
  private hit(a: Vec3, b: Vec3, ball: RAPIER.Ball, i: number, last: number): number | null {
    return this.cast(a, b, ball, i === 0 ? WINCH_GAP : 0, i === last ? HOOK_GAP : 0);
  }

  private cast(a: Vec3, b: Vec3, ball: RAPIER.Ball, skipA: number, skipB: number): number | null {
    const l = gap(a, b);
    const reach = l - skipA - skipB;
    if (reach <= 0.01) return null;
    const d = unit(less(b, a));
    const hit = this.physics.world.castShape(
      along(a, d, skipA),
      { x: 0, y: 0, z: 0, w: 1 },
      d,
      ball,
      0,
      reach,
      true,
      undefined,
      SOLID,
    );
    return hit ? skipA + hit.time_of_impact : null;
  }

  private free(p: Vec3): boolean {
    let free = true;
    this.physics.world.intersectionsWithShape(
      p,
      { x: 0, y: 0, z: 0, w: 1 },
      this.clearBall,
      () => (free = false),
      undefined,
      SOLID,
    );
    return free;
  }

  private measure(nodes: Vec3[]): number {
    let l = 0;
    for (let i = 1; i < nodes.length; i++) l += gap(nodes[i - 1]!, nodes[i]!);
    return l;
  }

  /**
   * The bends of the shortest clear way found from a to b. It looks at what stands in the way
   * from above, from each side and between, and pulls a line tight over each of those outlines.
   */
  private plan(a: Vec3, b: Vec3, skipA: number, skipB: number, depth: number): Vec3[] | null {
    if (this.cast(a, b, this.touchBall, skipA, skipB) === null) return [];
    const l = gap(a, b);
    if (l < 0.05) return null;
    const d = unit(less(b, a));
    const side = unit(Math.hypot(d.x, d.z) > 0.01 ? { x: -d.z, y: 0, z: d.x } : { x: 1, y: 0, z: 0 });
    const up = cross(side, d);
    let best: Vec3[] | null = null;
    let shortest = Infinity;
    // Trunks are too tall to go over. If they spoil every way, go over the rest and round them.
    for (const trunks of [true, false]) {
      for (const angle of [0, 0.55, -0.55, 1.1, -1.1, 1.57, -1.57]) {
        const out = along(
          { x: up.x * Math.cos(angle), y: up.y * Math.cos(angle), z: up.z * Math.cos(angle) },
          side,
          Math.sin(angle),
        );
        for (const height of [1.2, 4, 10]) {
          const way = this.over(a, b, out, height, trunks, skipA, skipB, best ? 1 : depth, shortest);
          if (!way) continue;
          const length = this.measure([a, ...way, b]);
          if (length < shortest) {
            shortest = length;
            best = way;
          }
          break;
        }
        if (shortest < l * 1.02) return best;
      }
      if (shortest < l * 1.3 + 0.5) break;
    }
    return best;
  }

  /** The line pulled tight over what is seen looking back at a-b from `height` out along `out`. */
  private over(
    a: Vec3,
    b: Vec3,
    out: Vec3,
    height: number,
    trunks: boolean,
    skipA: number,
    skipB: number,
    depth: number,
    most: number,
  ): Vec3[] | null {
    const { R, world } = this.physics;
    const l = gap(a, b);
    const n = Math.max(4, Math.min(48, Math.ceil(l / 0.25)));
    const back = { x: -out.x, y: -out.y, z: -out.z };
    const seen: { s: number; h: number }[] = [];
    for (let i = 1; i < n; i++) {
      const s = (l * i) / n;
      const ray = new R.Ray(along(at(a, b, i / n), out, height), back);
      const hit = world.castRay(
        ray,
        height,
        true,
        undefined,
        SOLID,
        undefined,
        undefined,
        trunks ? undefined : (c) => c.shapeType() !== R.ShapeType.Cylinder,
      );
      if (!hit) continue;
      if (hit.timeOfImpact < 0.05) return null;
      seen.push({ s, h: height - hit.timeOfImpact });
    }
    for (const room of [0.05, 0.12, 0.25]) {
      const hull = [{ s: 0, h: 0 }];
      for (const p of [...seen.map((q) => ({ s: q.s, h: q.h + room })), { s: l, h: 0 }]) {
        while (hull.length > 1) {
          const q = hull[hull.length - 1]!;
          const r = hull[hull.length - 2]!;
          if ((q.h - r.h) * (p.s - r.s) > (p.h - r.h) * (q.s - r.s)) break;
          hull.pop();
        }
        hull.push(p);
      }
      const nodes = hull.map((p, i) =>
        i === 0 ? a : i === hull.length - 1 ? b : along(at(a, b, p.s / l), out, p.h),
      );
      if (this.measure(nodes) >= most) return null;
      const way: Vec3[] = [];
      let ok = true;
      for (let i = 1; i < nodes.length && ok; i++) {
        const p = nodes[i - 1]!;
        const q = nodes[i]!;
        const sp = i === 1 ? skipA : 0;
        const sq = i === nodes.length - 1 ? skipB : 0;
        if (this.cast(p, q, this.touchBall, sp, sq) !== null) {
          const patch = depth < 1 && room > 0.2 ? this.plan(p, q, sp, sq, depth + 1) : null;
          if (patch) way.push(...patch);
          else ok = false;
        }
        if (i < nodes.length - 1) way.push(q);
      }
      if (ok) return way;
    }
    return null;
  }
}
