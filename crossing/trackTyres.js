import { Groups, groups } from '../src/sim/physics.ts';
import { rotate, unrotate } from '../src/sim/vehicle/math.ts';
import { SurfaceId as S } from '../src/data/surfaces.ts';

// Old tyres around a race circuit. The half-buried ones fold flat under a truck and spring back up.
// The stacked ones are loose, so a truck knocks them over and they lie where they stop until a retry.
export const tuning = {
  /** Top of a buried tyre above the ground, and of the same tyre folded flat under a wheel (m). */
  top: 0.465,
  flat: 0.09,
  /** How hard a buried tyre pushes back: just touched, and folded right over (N). */
  touch: 500,
  folded: 2600,
  /** Share of that push that also slows the truck. */
  drag: 0.6,
  /** How it stands up again: swings a second, and how quickly the wobble dies away. */
  swings: 2.6,
  settle: 0.2,
  /** Weight of one loose tyre (kg). */
  mass: 16,
};
const RUBBER = groups(
  Groups.LOOSE,
  Groups.TERRAIN | Groups.STATIC | Groups.VEHICLE | Groups.DYNAMIC | Groups.WALL | Groups.LOOSE,
);
const HALF_LENGTH = 0.425;
const upright = { x: 0, y: 0, z: 0 },
  from = { x: 0, y: 0, z: 0 },
  spot = { x: 0, y: 0, z: 0 };
// Where the buried tyre is measured, along its length, and how high it stands there.
const samples = [-0.28, 0, 0.28].map((along) => ({
  along,
  high: tuning.top - HALF_LENGTH + Math.sqrt(HALF_LENGTH ** 2 - along ** 2),
}));

/** A low hump where the buried tyre stands: what is left of it under a wheel. */
function hump(R, { x, y, s, turn }) {
  const points = [];
  for (const [across, along, high] of [
    [0.2, 0.42, -0.08],
    [0.07, 0.3, tuning.flat],
  ])
    for (const i of [-1, 1]) for (const j of [-1, 1]) points.push(i * across, high, j * along);
  return R.ColliderDesc.convexHull(new Float32Array(points)).setTranslation(x, y, -s).setRotation(turn);
}

/** Put this track's tyres into a new drive. `list` is every obstacle with a `rubber` kind. */
export function trackTyres(physics, list) {
  const { R, world } = physics;
  const buried = [],
    loose = [];
  for (const o of list) {
    if (o.rubber === 'buried') {
      const hit = world.createCollider(hump(R, o).setCollisionGroups(groups(Groups.STATIC, 0xffff)));
      physics.colliderSurface.set(hit.handle, S.Wood);
      buried.push({ ...o, z: -o.s, press: 1, stand: 1, speed: 0, side: 0, touched: false });
      continue;
    }
    const body = world.createRigidBody(
      // Held where it was stacked until something is about to touch it (`loosen`).
      R.RigidBodyDesc.fixed()
        .setTranslation(o.x, o.y, -o.s)
        .setRotation(o.turn)
        .setLinearDamping(0.25)
        .setAngularDamping(0.9),
    );
    world.createCollider(
      // A little smaller than it is drawn: neighbours in a wall are pressed into each other.
      R.ColliderDesc.roundCylinder(0.02, 0.26, 0.095)
        .setMass(tuning.mass)
        .setFriction(0.8)
        .setRestitution(0.25)
        .setCollisionGroups(RUBBER),
      body,
    );
    const at = pose(body);
    loose.push({ body, stack: o.stack, from: at, to: at, held: true, moved: false, resting: true });
  }
  return { buried, loose };
}
const pose = (body) => ({ p: { ...body.translation() }, q: { ...body.rotation() } });

/** Distance straight up from a point to the lowest part of a truck above it, or Infinity. */
function clearance(truck, x, y, z) {
  const { p, q, boxes, wheels, radius, halfWidth } = truck;
  unrotate(q, x - p.x, y - p.y, z - p.z, from);
  const u = unrotate(q, 0, 1, 0, upright);
  let best = Infinity;
  for (const b of boxes) {
    let near = 0,
      far = best;
    for (const [o, d, c, h] of [
      [from.x, u.x, b.cx, b.hx],
      [from.y, u.y, b.cy, b.hy],
      [from.z, u.z, b.cz, b.hz],
    ]) {
      if (Math.abs(d) < 1e-6) {
        if (Math.abs(o - c) > h) far = -1;
        continue;
      }
      const a = (c - h - o) / d,
        e = (c + h - o) / d;
      near = Math.max(near, Math.min(a, e));
      far = Math.min(far, Math.max(a, e));
    }
    if (near < far) best = near;
  }
  for (const w of wheels) {
    if (Math.abs(from.x - w.x) > halfWidth) continue;
    const oy = from.y - w.y,
      oz = from.z - w.z,
      a = u.y * u.y + u.z * u.z,
      b = oy * u.y + oz * u.z,
      c = oy * oy + oz * oz - radius * radius,
      root = b * b - a * c;
    if (a < 1e-6 || root <= 0) continue;
    const near = (-b - Math.sqrt(root)) / a,
      far = (-b + Math.sqrt(root)) / a;
    if (far > 0) best = Math.min(best, Math.max(0, near));
  }
  return best;
}

/** A truck as the tyres feel it. `drop` is how far each wheel hangs below its mounting. */
const solid = (body, t, drop) => ({
  body,
  /** Whether it can be pushed back. */
  free: true,
  p: body.translation(),
  q: body.rotation(),
  boxes: t.bodyBoxes ?? [],
  wheels: t.wheels.map((w, i) => ({ x: w.x, y: w.y - drop(i), z: w.z })),
  radius: t.wheelRadius,
  // The tyre has some width of its own, so the edge of a wheel folds it too.
  halfWidth: t.wheelWidth / 2 + 0.08,
  pace: Math.hypot(body.linvel().x, body.linvel().z),
});

/** Is part of this truck within `reach` of a point? */
function touches(truck, { x, y, z }, reach) {
  const { p, q, boxes, wheels, radius, halfWidth } = truck;
  unrotate(q, x - p.x, y - p.y, z - p.z, from);
  const near = (hx, hy, hz, cx, cy, cz) =>
    Math.hypot(
      Math.max(0, Math.abs(from.x - cx) - hx),
      Math.max(0, Math.abs(from.y - cy) - hy),
      Math.max(0, Math.abs(from.z - cz) - hz),
    ) < reach;
  return (
    boxes.some((b) => near(b.hx, b.hy, b.hz, b.cx, b.cy, b.cz)) ||
    wheels.some((w) => near(halfWidth, radius, radius, w.x, w.y, w.z))
  );
}
/** Let go of each stack that a truck, or a tyre already flying, is about to hit. */
function loosen(c, trucks, dt) {
  const { loose } = c.trackTyres,
    hit = new Set();
  const flying = loose.filter((t) => !t.held && !t.resting && t.pace > 1);
  for (const t of loose) {
    if (!t.held || hit.has(t.stack)) continue;
    const at = t.to.p;
    if (
      trucks.some(
        (truck) =>
          Math.abs(truck.p.x - at.x) < 6 &&
          Math.abs(truck.p.z - at.z) < 6 &&
          touches(truck, at, 0.4 + 1.5 * dt * truck.pace),
      ) ||
      flying.some(({ to: { p } }) => Math.hypot(p.x - at.x, p.z - at.z) < 0.76 && Math.abs(p.y - at.y) < 0.3)
    )
      hit.add(t.stack);
  }
  if (!hit.size) return;
  for (const t of loose)
    if (t.held && hit.has(t.stack)) {
      t.held = false;
      t.body.setBodyType(c.physics.R.RigidBodyType.Dynamic, true);
    }
}

/** Every truck and trailer in a drive, as the tyres and marker posts feel them. The driver's own is first. */
export function solids(c) {
  const v = c.vehicle;
  const trucks = [solid(v.body, v.tuning, (i) => v.wheels[i].shown)];
  if (c.trailer) trucks.push(solid(c.trailer.body, c.trailer.tuning, (i) => c.trailer.wheels[i].shown));
  // Other drivers' trucks (crossing/online.js). Only their pose is known.
  for (const { body, tuning: t } of c.otherTrucks?.values() ?? [])
    trucks.push({ ...solid(body, t, () => t.suspensionRestLength - t.suspensionTravel * 0.5), free: false });
  return trucks;
}

/** Before the physics step: trucks press on the buried tyres, and the driver's own is pushed back. */
export function pressTyres(c, trucks, dt) {
  const { buried, loose } = c.trackTyres;
  if (!buried.length && !loose.length) return;
  const v = c.vehicle;
  loosen(c, trucks, dt);
  for (const m of buried) {
    let press = 1,
      by = null;
    for (const truck of trucks) {
      if (Math.abs(truck.p.x - m.x) > 5 || Math.abs(truck.p.z - m.z) > 5) continue;
      for (const { along, high } of samples) {
        rotate(m.turn, 0, 0, along, spot);
        const gap = clearance(truck, m.x + spot.x, m.y, m.z + spot.z);
        if (gap / high < press) {
          press = gap / high;
          by = { truck, x: m.x + spot.x, y: m.y + gap, z: m.z + spot.z };
        }
      }
    }
    if (by) {
      const pace = by.truck.body.velocityAtPoint(by),
        speed = Math.hypot(pace.x, pace.z);
      if (!m.touched) {
        // It folds away from whatever meets it, and stays folded that way until it is let go.
        const across = unrotate(m.turn, pace.x, 0, pace.z, spot).x;
        m.side = speed > 0.05 ? across / speed : 0;
        if (Math.abs(m.side) < 0.25) m.side = m.side < 0 ? -0.25 : 0.25;
      }
      if (by.truck === trucks[0]) {
        const push = (tuning.touch + (tuning.folded - tuning.touch) * (1 - press)) * dt,
          slow = (tuning.drag * push) / Math.max(speed, 1);
        v.body.applyImpulseAtPoint({ x: -pace.x * slow, y: push, z: -pace.z * slow }, by, true);
      }
    }
    m.touched = !!by;
    m.press = press;
    // A springy tyre: pressed down at once, then up again with a wobble.
    if (press < 1 || m.stand !== 1 || m.speed !== 0) {
      const w = 2 * Math.PI * tuning.swings;
      m.speed += (w * w * (1 - m.stand) - 2 * tuning.settle * w * m.speed) * dt;
      m.stand += m.speed * dt;
      if (m.stand > press && press < 1) {
        m.stand = press;
        m.speed = Math.min(0, m.speed);
      }
      m.stand = Math.min(1.12, Math.max(tuning.flat / tuning.top, m.stand));
      if (press === 1 && Math.abs(1 - m.stand) < 0.002 && Math.abs(m.speed) < 0.02) {
        m.stand = 1;
        m.speed = 0;
      }
    }
  }
}

/** After the physics step: follow the loose tyres that are moving. */
export function followTyres(c, sound) {
  let struck = 0;
  for (const t of c.trackTyres.loose) {
    if (t.held) continue;
    t.from = t.to;
    if (t.body.isSleeping()) {
      t.resting = true;
      continue;
    }
    t.to = pose(t.body);
    const v = t.body.linvel();
    t.pace = Math.hypot(v.x, v.y, v.z);
    if (t.resting) struck = Math.max(struck, t.pace);
    t.resting = false;
    t.moved = true;
  }
  if (struck > 1.5 && c.time - (c.trackTyres.heard ?? -1) > 0.25) {
    c.trackTyres.heard = c.time;
    sound?.wheelImpact(Math.min(4, struck));
  }
}
