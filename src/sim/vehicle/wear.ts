import { SurfaceId, surfaces } from '../../data/surfaces';
import { wearTuning as W } from '../../data/tools';
import type { VehicleCondition } from './condition';
import type { Vec3 } from './math';
import type { Vehicle } from './vehicle';

/** Mud washes off. Paint loss, deformed panels and broken glass last for the drive. */
export function updateWear(v: Vehicle, dt: number): boolean {
  const c = v.condition;
  const dirt = c.dirt;
  const speedF = Math.min(1.5, Math.abs(v.speed) / W.dirtSpeedRef);
  let rate = 0;
  let mud = 0;
  let water = 0;
  let contacts = 0;
  for (const w of v.wheels) {
    water = Math.max(water, w.water);
    if (!w.contact) continue;
    contacts++;
    const s = surfaces[w.surface];
    // Spinning wheels throw dirt and mud even when the car isn't going anywhere.
    if (s.dirtRate > 0) rate += s.dirtRate * Math.max(speedF, w.spin * 2.5);
    if (w.surface === SurfaceId.Mud || w.surface === SurfaceId.BlackSoil) mud++;
  }
  if (contacts > 0) rate /= contacts;
  const forward = v.speed >= 0;
  const add = (zone: keyof typeof dirt, k: number) => (dirt[zone] = Math.min(1, dirt[zone] + rate * k * dt));
  if (rate > 0) {
    add('wheels', 2.2);
    add('sides', 1.0);
    add('rear', forward ? 1.3 : 0.5);
    add('front', forward ? 0.45 : 1.2);
  }
  if (mud > 0) c.mudShare = Math.min(1, c.mudShare + dt * 0.6);
  else if (rate > 0) c.mudShare = Math.max(0, c.mudShare - dt * 0.03);
  // Water washes off some of it.
  if (water > 0.05) {
    const k = W.washRate * Math.min(1, water) * dt;
    for (const zone of ['front', 'sides', 'rear'] as const) {
      const floor = Math.min(dirt[zone], W.washFloor);
      dirt[zone] = Math.max(floor, dirt[zone] - k);
    }
    dirt.wheels = Math.max(0, dirt.wheels - k * 2);
  }

  const hit = v.bodyContact;
  if (!hit.impulse) return false;
  // Use the impulse on this panel, not a velocity change from braking,
  // winching, dropping onto the tyres or landing on a skid plate.
  const speed = hit.impulse / v.mass;
  // Over on its side or roof, the truck comes down with all its weight on thin panels and pillars.
  const rolled = !hit.peer && v.up().y < W.rolledUp;
  const threshold = rolled ? W.rolledThreshold : W.dentThreshold;
  const dented = speed > threshold;
  if (!dented && speed < 0.55 && (hit.rub < W.scrapeSpeed || speed < 0.012)) return false;

  const crush = dented ? (speed - threshold + 0.8) * (rolled ? W.rolledPerMs : W.dentPerMs) : 0;
  const { point, inward } = hit;
  if (!rolled || !dented) return press(c, point, inward, crush, hit.rub);

  // The ground presses on a whole edge at once, not one spot, and a roof folds down as well as in.
  const b = v.tuning.bodyBoxes[hit.box];
  const roof = b.cy + b.hy > W.roofHeight && point.y > b.cy;
  const down = roof ? W.roofDrop * (1 - Math.abs(inward.y)) : 0;
  const size = Math.hypot(inward.x, inward.y - down, inward.z);
  const push = { x: inward.x / size, y: (inward.y - down) / size, z: inward.z / size };
  let any = press(c, point, push, crush, hit.rub);
  const axis = Math.abs(push.z) > 0.6 ? 'x' : 'z';
  const [middle, half] = axis === 'x' ? [b.cx, b.hx] : [b.cz, b.hz];
  for (const side of [-1, 1]) {
    const at = Math.min(middle + half, Math.max(middle - half, point[axis] + side * W.rolledSpread));
    if (Math.abs(at - point[axis]) < W.rolledSpread / 2) continue;
    any = press(c, { ...point, [axis]: at }, push, crush * W.rolledShare, hit.rub) || any;
  }
  if (roof && crush > W.lensDepth) {
    // The cab twists as one: the far edge leans over and drops, and so does the frame round the windscreen.
    const lean = crush * W.roofTwist;
    const far = { x: 2 * b.cx - point.x, y: point.y, z: point.z };
    if (Math.abs(far.x - point.x) > b.hx)
      press(c, far, { x: push.x * 0.5, y: -Math.sqrt(1 - push.x ** 2 / 4), z: 0 }, lean, 0);
    press(c, { x: b.cx, y: b.cy + b.hy, z: b.cz - b.hz }, { x: 0, y: -1, z: 0 }, lean, 0);
  }
  return any;
}

/** Mark the body at a point, `crush` metres deep (0 for a scrape). True if the metal gave. */
function press(c: VehicleCondition, at: Vec3, inward: Vec3, crush: number, rub: number): boolean {
  const dented = crush > 0;
  const { x, y, z } = at;
  const { x: nx, y: ny, z: nz } = inward;
  const near = c.dents.findIndex(
    (d) =>
      d.nx * nx + d.ny * ny + d.nz * nz > 0.45 &&
      (x - d.x) ** 2 + (y - d.y) ** 2 + (z - d.z) ** 2 < 0.34 ** 2,
  );
  const old = c.dents[near];
  // Sample a continuous scrape once per strip of paint. Only another
  // blow can deepen the metal, and a scuff never triggers a crash sound.
  if (old && (!dented || old.depth >= W.dentMaxDepth)) return false;
  const depth = Math.min(W.dentMaxDepth, Math.max(crush, (old?.depth ?? 0) + crush * 0.65));
  const radius = dented ? Math.min(1.02, 0.43 + depth * 2.55) : 0.31 + Math.min(0.23, rub * 0.043);
  const mark = { x, y, z, nx, ny, nz, depth, radius };
  if (old) {
    // Keep the centre of a crease in place as it deepens.
    c.dents[near] = old.depth ? { ...old, depth, radius } : mark;
  } else if (c.dents.length < W.maxDents) c.dents.push(mark);
  else {
    // A long rub against a wall mustn't mend a broken lamp or window.
    const lightest = c.dents.reduce((i, d, j) => (d.depth < c.dents[i].depth ? j : i), 0);
    if (c.dents[lightest].depth >= W.lensDepth || depth <= c.dents[lightest].depth) return false;
    c.dents[lightest] = mark;
  }
  return dented;
}
