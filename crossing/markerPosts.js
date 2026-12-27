import * as T from 'three';
import { country } from '../expeditions/route.js';
import { Groups, groups } from '../src/sim/physics.ts';
import { rotate, unrotate, cross } from '../src/sim/vehicle/math.ts';

// Marker posts beside the tracks. Thin stakes drop as soon as a truck touches them. Thick posts hold
// until they are pushed hard enough, then lean over in the ground and stay there until a retry.
export const tuning = {
  /** How hard a post of the `size` radius (m) resists being pushed over (N·m). Thinner ones resist less. */
  hold: 9000,
  size: 0.16,
  thinner: 1.3,
  /** Lean at which the ground has let go of it (rad). */
  loose: 1.2,
  /** A stake's resistance (N·m). */
  stake: 40,
  /** A post leaning further than this no longer holds a winch (rad). */
  winch: 0.35,
};
const { abs, cos, hypot, max, min, sin, PI } = Math;
/** Only a winch rope catches on a post's own shape. Trucks are handled below. */
const ROPE_ONLY = groups(Groups.ROPE, Groups.ROPE);
const STEP = 0.025;
const local = { x: 0, y: 0, z: 0 },
  pace = { x: 0, y: 0, z: 0 },
  spot = { x: 0, y: 0, z: 0 };

/**
 * Put this track's posts into a new drive. An obstacle's `marker` says how it gives way:
 * `stake` (thin) or not, `y` where it enters the ground, `high`, and the `parts` that are drawn.
 */
export function markerPosts(list, heightAt) {
  return list.map(({ x, s, r, marker }) => ({
    x,
    y: marker.y,
    z: -s,
    r,
    high: marker.high,
    stake: !!marker.stake,
    hold: marker.stake ? tuning.stake : tuning.hold * (r / tuning.size) ** tuning.thinner,
    heightAt,
    // The lean, as an angle along x and z (rad), now and one step ago.
    lean: { x: 0, z: 0 },
    from: { x: 0, z: 0 },
    turning: 0,
    touched: false,
    down: false,
    anchor: null,
    colliders: [],
  }));
}
/** Keep a post's shape for the winch rope to bend round. */
export function ropeShape(physics, shape) {
  return physics.world.createCollider(shape.setCollisionGroups(ROPE_ONLY));
}

/** How far a post can lean towards (dx, dz) before it lies on the ground. */
function flat(m, dx, dz) {
  const rise = m.heightAt(m.x + dx * m.high, m.z + dz * m.high) + m.r - m.y;
  return min(2, max(0.9, PI / 2 - Math.atan2(rise, m.high)));
}

/**
 * Where a post, leaning by (lx, lz), is inside a truck: how deep, which way out along the ground
 * (none if the truck is on top of it) and where. Null when it is clear.
 */
function contact(m, truck, lx, lz, dt) {
  const { p, q, boxes, wheels, radius, halfWidth, body } = truck;
  const lean = hypot(lx, lz),
    out = lean > 1e-6 ? sin(lean) / lean : 1,
    up = cos(lean);
  const n = Math.ceil(m.high / 0.1);
  let found = null;
  for (let i = 1; i <= n; i++) {
    const t = (m.high * i) / n,
      x = m.x + lx * out * t,
      y = m.y + up * t,
      z = m.z + lz * out * t;
    unrotate(q, x - p.x, y - p.y, z - p.z, local);
    if (abs(local.x) > 2 || abs(local.y) > 3 || abs(local.z) > 5) continue;
    let deep = 0,
      nx = 0,
      nz = 0;
    // A face only counts if the post could have just come in through it.
    const faces = (sides, below) => {
      const v = body.velocityAtPoint({ x, y, z });
      unrotate(q, v.x, v.y, v.z, pace);
      let best = Infinity,
        bx = 0,
        bz = 0;
      for (const [depth, fx, fz] of sides) {
        const into = max(0, pace.x * fx + pace.z * fz);
        if (depth < best && depth <= 1.5 * into * dt + 0.06) [best, bx, bz] = [depth, fx, fz];
      }
      // Otherwise it is underneath, and gets pressed down the way it already leans.
      if (lean > 0.35 && below < best) [best, bx, bz] = [below, 0, 0];
      if (best === Infinity) best = 0.05;
      if (best > deep) [deep, nx, nz] = [best, bx, bz];
    };
    for (const b of boxes) {
      const x0 = local.x - b.cx,
        y0 = local.y - b.cy,
        z0 = local.z - b.cz,
        hx = b.hx + m.r,
        hz = b.hz + m.r;
      if (abs(x0) >= hx || abs(y0) >= b.hy || abs(z0) >= hz) continue;
      faces(
        [
          [hz - z0, 0, 1],
          [hz + z0, 0, -1],
          [hx - x0, 1, 0],
          [hx + x0, -1, 0],
        ],
        y0 + b.hy,
      );
    }
    for (const w of wheels) {
      const x0 = local.x - w.x,
        y0 = local.y - w.y,
        z0 = local.z - w.z,
        hx = halfWidth + m.r,
        half = (radius + m.r) ** 2 - y0 * y0;
      if (abs(x0) >= hx || half <= z0 * z0) continue;
      const hz = Math.sqrt(half);
      faces(
        [
          [hz - z0, 0, 1],
          [hz + z0, 0, -1],
          [hx - x0, 1, 0],
          [hx + x0, -1, 0],
        ],
        0.04,
      );
    }
    // The lowest place that is properly touching: the post leans away from everything above it.
    if (deep > 0 && (!found || deep > 1.4 * found.deep)) found = { deep, nx, nz, x, y, z };
  }
  if (found && (found.nx || found.nz)) {
    rotate(q, found.nx, 0, found.nz, spot);
    const l = hypot(spot.x, spot.z) || 1;
    found.nx = spot.x / l;
    found.nz = spot.z / l;
  }
  return found;
}

/** What it would take to stop a body at a point along (nx, nz): its mass as felt there (kg). */
function felt(body, at, nx, nz) {
  const c = body.worldCom(),
    r = cross({ x: at.x - c.x, y: at.y - c.y, z: at.z - c.z }, { x: nx, y: 0, z: nz }),
    [xx, xy, xz, yy, yz, zz] = body.effectiveWorldInvInertia().elements;
  const spin =
    r.x * (xx * r.x + xy * r.y + xz * r.z) +
    r.y * (xy * r.x + yy * r.y + yz * r.z) +
    r.z * (xz * r.x + yz * r.y + zz * r.z);
  return 1 / (body.invMass() + spin);
}

/** Before the physics step: trucks push the posts over, and the thick ones push back. */
export function pushPosts(c, trucks, dt, sound) {
  for (const m of c.markerPosts) {
    m.from.x = m.lean.x;
    m.from.z = m.lean.z;
    if (m.down) continue;
    let touched = false;
    for (const truck of trucks) {
      if (abs(truck.p.x - m.x) > 6 + m.high || abs(truck.p.z - m.z) > 6 + m.high) continue;
      const hit = contact(m, truck, m.lean.x, m.lean.z, dt);
      if (!hit) continue;
      touched = true;
      const lean = hypot(m.lean.x, m.lean.z);
      const v = truck.body.velocityAtPoint(hit);
      const speed = hypot(v.x, v.z);
      // Pushed along the ground by an upright face, or pressed down by whatever is on top.
      let { nx, nz } = hit;
      const under = !nx && !nz;
      if (under) {
        const l = lean > 0.05 ? lean : speed > 0.01 ? speed : 0;
        if (l) [nx, nz] = lean > 0.05 ? [m.lean.x / l, m.lean.z / l] : [v.x / l, v.z / l];
        else nx = 1;
      }
      const into = v.x * nx + v.z * nz;
      if (!m.touched && speed > 0.4) {
        if (m.stake) sound?.wheelImpact(min(1.5, 0.5 + speed * 0.1));
        else if (lean < 0.05) sound?.bodyKnock(min(6000, 900 * speed));
      }
      m.touched = true;
      let gives = true;
      // Another driver's truck (crossing/online.js) can't be pushed back from here.
      if (truck.free && lean < tuning.loose) {
        // Its own winch rope pulls a post towards the truck as hard as the truck pushes it away.
        const hooked = m.anchor && c.winch.anchor === m.anchor ? 3 : 1;
        const most = (hooked * m.hold * (1 - lean / tuning.loose) * dt) / max(0.4, hit.y - m.y);
        // Enough to stop the truck and ease it back out, up to what the ground can bear.
        const ease = under ? 0 : min(0.3, (0.15 * max(0, hit.deep - 0.004)) / dt);
        const stop = felt(truck.body, hit, nx, nz) * max(0, into + ease);
        gives = stop > most || under || m.stake;
        const push = min(stop, most);
        if (push > 0) truck.body.applyImpulseAtPoint({ x: -nx * push, y: 0, z: -nz * push }, hit, true);
      }
      if (!gives) continue;
      // Lean until it is clear of the truck, or lying on the ground.
      let { x, z } = m.lean;
      for (let i = 0; i < 140; i++) {
        x += nx * STEP;
        z += nz * STEP;
        const l = hypot(x, z) || 1;
        if (l >= flat(m, x / l, z / l)) {
          m.down = true;
          break;
        }
        if (!contact(m, truck, x, z, dt)) break;
      }
      m.lean.x = x;
      m.lean.z = z;
      m.turning = min(7, max(0, hypot(x, z) - lean) / dt);
    }
    if (!touched) m.touched = false;
    const lean = hypot(m.lean.x, m.lean.z);
    if (m.stake && lean > 0 && !touched && !m.down) {
      // Nothing holds a stake once it is loose: it falls.
      m.turning += ((14.7 / m.high) * sin(lean) + 1) * dt;
      const now = lean + m.turning * dt;
      m.lean.x *= now / lean;
      m.lean.z *= now / lean;
    }
    settle(c, m);
  }
}
/** Stop at the ground, and let go of a winch rope once it leans too far. */
function settle(c, m) {
  const lean = hypot(m.lean.x, m.lean.z);
  if (!lean) return;
  const most = flat(m, m.lean.x / lean, m.lean.z / lean);
  if (lean >= most) {
    m.lean.x *= most / lean;
    m.lean.z *= most / lean;
    m.down = true;
  }
  if (lean < tuning.winch || !m.colliders.length) return;
  for (const shape of m.colliders) c.physics.world.removeCollider(shape, false);
  m.colliders = [];
  if (c.winch.anchor === m.anchor) c.winch.detach();
  c.anchors = c.anchors.filter((a) => a !== m.anchor);
}

/** Draw the posts where the drive has pushed them. A new drive stands them all up again. */
export function markerView(scene, obstacles) {
  const list = obstacles.filter((o) => o.marker);
  const sun = scene.children.find((o) => o.isDirectionalLight);
  const upright = list.map(({ marker }) =>
    marker.parts.map((part) => {
      part.updateMatrix();
      return part.matrix.clone();
    }),
  );
  const drawn = list.map(() => ({ x: 0, z: 0 }));
  const tilt = new T.Matrix4(),
    slide = new T.Matrix4(),
    axis = new T.Vector3();
  let moving = false;
  return (c, alpha = 1) => {
    let changed = false;
    c.markerPosts.forEach((m, i) => {
      const x = m.from.x + (m.lean.x - m.from.x) * alpha,
        z = m.from.z + (m.lean.z - m.from.z) * alpha,
        last = drawn[i];
      if (last.x === x && last.z === z) return;
      last.x = x;
      last.z = z;
      changed = true;
      const lean = hypot(x, z);
      axis.set(z, 0, -x).normalize();
      tilt.makeRotationAxis(axis, lean);
      tilt
        .premultiply(slide.makeTranslation(m.x, m.y, m.z))
        .multiply(slide.makeTranslation(-m.x, -m.y, -m.z));
      list[i].marker.parts.forEach((part, k) => {
        part.matrixAutoUpdate = false;
        part.matrix.multiplyMatrices(tilt, upright[i][k]);
        part.matrixWorldNeedsUpdate = true;
      });
    });
    // Draw the shadows again once they have all come to rest. The open tracks draw theirs once, before
    // anything is hidden behind the camera, so a fallen post keeps its old shadow there.
    if (moving && !changed && !country) sun.shadow.needsUpdate = true;
    moving = changed;
  };
}
