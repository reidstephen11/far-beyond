import { SurfaceId, surfaces } from '../../data/surfaces';
import { wearTuning as W } from '../../data/tools';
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
  const dented = speed > W.dentThreshold;
  if (!dented && speed < 0.55 && (hit.rub < W.scrapeSpeed || speed < 0.012)) return false;

  const { x, y, z } = hit.point;
  const { x: nx, y: ny, z: nz } = hit.inward;
  const near = c.dents.findIndex(
    (d) =>
      d.nx * nx + d.ny * ny + d.nz * nz > 0.45 &&
      (x - d.x) ** 2 + (y - d.y) ** 2 + (z - d.z) ** 2 < 0.34 ** 2,
  );
  const old = c.dents[near];
  // Sample a continuous scrape once per strip of paint. Only another
  // blow can deepen the metal, and a scuff never triggers a crash sound.
  if (old && (!dented || old.depth >= W.dentMaxDepth)) return false;
  const crush = dented ? (speed - W.dentThreshold + 0.8) * W.dentPerMs : 0;
  const depth = Math.min(W.dentMaxDepth, Math.max(crush, (old?.depth ?? 0) + crush * 0.65));
  const radius = dented ? Math.min(1.02, 0.43 + depth * 2.55) : 0.31 + Math.min(0.23, hit.rub * 0.043);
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
