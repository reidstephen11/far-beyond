// Run via vite-node. Checks Smoko Spur's ground, water, gaps, starting places and checkpoints. No driving.
import assert from 'node:assert/strict';
import { MeshLambertMaterial } from 'three';
globalThis.location = { pathname: '/', search: '?track=smoko' };
const { expedition: r } = await import('../expeditions/route.js');
const { staged, ground, road } = await import('../crossing/drive.js');
const { surfaceHeight } = await import('../expeditions/land.js');
const { terrain } = await import('../smoko/land.js');
const { slabs, tors, drawBoulders } = await import('../smoko/stone.js');
const { timber, solids } = await import('../smoko/logs.js');
const { cloud, holes } = await import('../smoko/route.js');
const { course, points } = await import('../challenges/track.js');
const { returnTrip } = await import('../crossing/return.js');
const { init, create } = await import('../crossing/simulation.js');
const { SurfaceId: S } = await import('../src/data/surfaces.ts');
const trip = returnTrip(new URLSearchParams('direction=reverse'));
assert.equal(staged, r);
assert.equal(course(), 'smoko');
assert.equal(points.length, 7);

const g = terrain(),
  pos = g.attributes.position.array,
  height = surfaceHeight(g);
assert.ok(pos.every(Number.isFinite) && g.attributes.color.array.every(Number.isFinite));
const depth = (a, s) => r.depth(road(s) + a, s, height(road(s) + a, s));

// The pale gravel stays shallow the whole way along the river. The holes beside it don't.
for (let s = 42; s <= 100; s += 0.5) {
  const lanes = [-1.6, -1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2, 1.6].map((a) =>
    Math.max(depth(a - 0.8, s), depth(a + 0.8, s)),
  );
  assert.ok(Math.min(...lanes) < 0.7, 'No shallow line through the river at ' + s);
  assert.equal(r.waterAt(road(s), s), 0);
}
for (const [s, u] of holes) {
  assert.ok(depth(u, s) > 0.85, 'Hole at ' + s);
  assert.equal(r.surface(road(s) + u, s), S.SoftBed);
}
assert.equal(r.surface(road(355), 355), S.Rock);
assert.equal(r.surface(road(210), 210), S.Clay);
// Start under the cloud and finish well above it.
assert.ok(ground(road(180), 180) < cloud - 8 && ground(road(318), 318) > cloud + 7);

// Room for the widest truck between the boulders on every part of the track.
const boulders = [];
drawBoulders({ add() {} }, boulders, new MeshLambertMaterial());
let tightest = [Infinity];
for (let s = 0; s < r.end; s += 0.25) {
  let left = -6,
    right = 6;
  const floor = ground(road(s), s);
  for (const { vertices: v, x, s: at, r: reach } of boulders) {
    if (Math.abs(at - s) > reach + 1) continue;
    for (let i = 0; i < v.length; i += 3) {
      if (Math.abs(-v[i + 2] - s) > 0.45 || v[i + 1] < floor + 0.25 || v[i + 1] > floor + 2.1) continue;
      const a = v[i] - road(s);
      if (x < road(s)) left = Math.max(left, a);
      else right = Math.min(right, a);
    }
  }
  if (right - left < tightest[0]) tightest = [right - left, s, left, right];
}
console.log('tightest gap', tightest.map((n) => n.toFixed(2)).join(' '));
assert.ok(tightest[0] > 2.75 && tightest[0] < 3.6 && tightest[1] > 478 && tightest[1] < 494, 'The Keyhole');
assert.ok(tightest[2] < -1.2 && tightest[3] > 1.2);

const logs = timber();
for (const { a, b } of logs) for (const { x, y, z } of [a, b]) assert.ok([x, y, z].every(Number.isFinite));
const obstacles = [
  { terrain: true, points: pos, indices: g.index.array },
  ...slabs(),
  ...boulders,
  ...solids(logs),
];
assert.ok(tors().length > 100);

const state = { phase: 'driving', vehicle: { up: () => ({ y: 1 }) }, retryAt: 10, depth: 0 };
for (const { stop } of r.stages) {
  Object.assign(state, { s: stop + 0.1, x: road(stop) });
  r.progress(state);
  assert.equal(state.retryAt, stop);
  assert.equal(state.phase, 'driving');
}
Object.assign(state, { s: r.end + 0.12, x: road(r.end) + 6 });
r.progress(state);
assert.equal(state.phase, 'driving');
state.x = road(r.end);
r.progress(state);
assert.equal(state.phase, 'finished');

const R = await init();
for (const stop of [...r.stages.map((h) => h.stop), r.end])
  for (const reverse of [true, false]) {
    if ((reverse && stop === 10) || (!reverse && stop === r.end)) continue;
    const slots = r.clearing(stop, reverse);
    for (const [i, [s, side]] of slots.entries()) {
      assert.ok(Math.abs(ground(road(s) + side, s) - ground(road(s), s)) < 0.1, 'Level start at ' + stop);
      assert.equal(r.waterAt(road(s) + side, s), null);
      for (const [z, a] of slots.slice(0, i)) assert.ok(Math.abs(z - s) > 6.5 || Math.abs(a - side) > 2.65);
    }
    const c = create(R, obstacles, 'ranger', stop, 0, null, reverse ? trip : null);
    assert.ok(c.vehicle.up().y > 0.995);
    assert.equal(c.depth, 0);
    assert.ok(c.tyres.every((w) => w.contact));
    c.towBoat();
    assert.ok(!c.trailer.tipped);
    assert.ok(Math.cos(c.yaw) * (reverse ? -1 : 1) > 0.99);
    c.physics.free();
  }
console.log(
  'Smoko Spur ground, river, gaps, checkpoints, finish, convoy places, truck and trailer starts passed',
);
