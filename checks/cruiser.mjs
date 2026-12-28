// Run via vite-node. Checks Cruiser Park's ground, creek, gaps, starting places and checkpoints. No driving.
import assert from 'node:assert/strict';
import { MeshLambertMaterial } from 'three';
globalThis.location = { pathname: '/', search: '?track=cruiser' };
const { expedition: r } = await import('../expeditions/route.js');
const { staged, ground, road } = await import('../crossing/drive.js');
const { surfaceHeight } = await import('../expeditions/land.js');
const { terrain } = await import('../cruiser/land.js');
const { slabs, tors } = await import('../cruiser/stone.js');
const { drawBoulders } = await import('../smoko/stone.js');
const { holes, stages, steps, scoops, slot, stairs, lanes } = await import('../cruiser/route.js');
const { course, points } = await import('../challenges/track.js');
const { returnTrip } = await import('../crossing/return.js');
const { init, create } = await import('../crossing/simulation.js');
const { SurfaceId: S } = await import('../src/data/surfaces.ts');
const trip = returnTrip(new URLSearchParams('direction=reverse'));
assert.equal(staged, r);
assert.equal(course(), 'cruiser');
assert.equal(points.length, 7);

const g = terrain(),
  pos = g.attributes.position.array,
  height = surfaceHeight(g);
assert.ok(pos.every(Number.isFinite) && g.attributes.color.array.every(Number.isFinite));
const depth = (a, s) => r.depth(road(s) + a, s, height(road(s) + a, s));

// The creek crosses the track twice, shallow then deep, with a line past every hole in the pool.
let deepest = 0;
for (let s = 29; s <= 94; s += 0.5) {
  if (s > 37 && s < 78) continue;
  const lines = [-1.6, -1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2, 1.6].map((a) =>
    Math.max(depth(a - 0.8, s), depth(a + 0.8, s)),
  );
  const best = Math.min(...lines);
  deepest = Math.max(deepest, best);
  assert.ok(best < 0.95, 'No line through the creek at ' + s);
  assert.equal(r.waterAt(road(s), s), 0);
}
assert.ok(deepest > 0.6, 'The brown pool');
assert.equal(r.waterAt(road(56), 56), null);
for (const [s, u] of holes) assert.ok(depth(u, s) > 0.8, 'Hole at ' + s);
// Each canyon step stands clear of the ground in front of it, and higher on its high side.
for (const [s, skew, high] of steps) {
  const rises = [high, -high].map(
    (u) => ground(road(s) + u, s + skew * u + 0.8) - ground(road(s) + u, s + skew * u - 0.6),
  );
  assert.ok(rises[0] > 0.3 && rises[0] > rises[1], 'Step at ' + s);
}
// Ledges or shale up the face of Telecom Hill, then clay full of holes.
for (const [s] of stairs) assert.ok(lanes(-2, s).steps > 0.9 && lanes(3.5, s).shale > 0.9);
for (const [s, u, , , deep] of scoops) {
  assert.ok(lanes(u, s).ruts > 0.9);
  assert.ok(ground(road(s) - u, s) - ground(road(s) + u, s) > deep * 0.4, 'Hole at ' + s);
}
assert.ok(ground(road(r.end), r.end) > ground(road(546), 546) + 25);

// Camp Road's slot is deep enough to hang a truck up, and narrow enough to straddle.
for (let s = 326; s < 388; s += 2) {
  const floor = ground(road(s) + slot(s), s);
  assert.ok(ground(road(s) + slot(s) - 1.3, s) - floor > 0.4, 'Slot at ' + s);
  assert.ok(ground(road(s) + slot(s) + 1.3, s) - floor > 0.4, 'Slot at ' + s);
}

// Room for the widest truck between the boulders on every part of the track.
const boulders = [];
drawBoulders({ add() {} }, boulders, new MeshLambertMaterial(), { list: tors(), middle: road });
let tightest = [Infinity];
for (let s = 0; s < r.end; s += 0.25) {
  let left = -6,
    right = 6;
  const floor = ground(road(s), s);
  for (const { vertices: v, x, s: at, r: reach } of boulders) {
    if (Math.abs(at - s) > reach + 1) continue;
    for (let i = 0; i < v.length; i += 3) {
      // Rocks a tyre can climb don't narrow the track.
      if (Math.abs(-v[i + 2] - s) > 0.45 || v[i + 1] < floor + 0.55 || v[i + 1] > floor + 2.1) continue;
      const a = v[i] - road(s);
      if (x < road(s)) left = Math.max(left, a);
      else right = Math.min(right, a);
    }
  }
  if (right - left < tightest[0]) tightest = [right - left, s, left, right];
}
console.log('tightest gap', tightest.map((n) => n.toFixed(2)).join(' '));
assert.ok(tightest[0] > 2.75);

const obstacles = [{ terrain: true, points: pos, indices: g.index.array }, ...slabs(), ...boulders];
const state = { phase: 'driving', vehicle: { up: () => ({ y: 1 }) }, retryAt: 10, depth: 0 };
for (const { stop } of r.stages) {
  Object.assign(state, { s: stop + 0.1, x: road(stop) });
  r.progress(state);
  assert.equal(state.retryAt, stop);
  assert.equal(state.phase, 'driving');
}
Object.assign(state, { s: r.end + 0.12, x: road(r.end) + 9 });
r.progress(state);
assert.equal(state.phase, 'driving');
state.x = road(r.end);
r.progress(state);
assert.equal(state.phase, 'finished');

const R = await init();
for (const stop of [...stages.map((h) => h.stop), r.end])
  for (const reverse of [true, false]) {
    if ((reverse && stop === 10) || (!reverse && stop === r.end)) continue;
    const slots = r.clearing(stop, reverse);
    for (const [i, [s, side]] of slots.entries()) {
      assert.ok(Math.abs(ground(road(s) + side, s) - ground(road(s), s)) < 0.1, 'Level start at ' + stop);
      assert.equal(r.waterAt(road(s) + side, s), null);
      for (const [z, a] of slots.slice(0, i)) assert.ok(Math.abs(z - s) > 6.5 || Math.abs(a - side) > 2.65);
    }
    const c = create(R, obstacles, 'ranger', stop, 0, null, reverse ? trip : null);
    assert.ok(c.vehicle.up().y > 0.995, 'Flat start at ' + stop);
    assert.equal(c.depth, 0);
    assert.ok(c.tyres.every((w) => w.contact));
    c.towBoat();
    assert.ok(!c.trailer.tipped);
    assert.ok(Math.cos(c.yaw) * (reverse ? -1 : 1) > 0.95);
    c.physics.free();
  }
console.log(
  'Cruiser Park ground, creek, gaps, checkpoints, finish, convoy places, truck and trailer starts passed',
);
// The surface under a wheel matches what it looks like.
assert.equal(r.surface(road(350), 350), S.Clay);
assert.equal(r.surface(road(85), 85), S.Water);
assert.equal(r.surface(road(56), 56), S.Gravel);
assert.equal(r.surface(road(520), 520), S.Clay);
