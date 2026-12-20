// Run via vite-node with TRACK=cape and TRACK=moab. No throttle or automatic driver.
import assert from 'node:assert/strict';
const id = process.env.TRACK;
assert.ok(['cape', 'moab'].includes(id));
globalThis.location = { pathname: '/', search: '?track=' + id };
const { expedition: r } = await import('../expeditions/route.js');
const { staged, ground, road } = await import('../crossing/drive.js');
const { terrain } = await import('../expeditions/land.js');
const { logs } = await import('../expeditions/creeks.js');
const { course } = await import('../challenges/track.js');
const { returnTrip } = await import('../crossing/return.js');
const { init, create } = await import('../crossing/simulation.js');
const { SurfaceId: S } = await import('../src/data/surfaces.ts');
const trip = returnTrip(new URLSearchParams('direction=reverse'));
assert.equal(staged, r);
assert.equal(course(), id);
const g = terrain(r);
const pos = g.attributes.position.array;
assert.ok(pos.every(Number.isFinite));
const obstacles = [{ terrain: true, points: pos, indices: g.index.array }];
if (id === 'cape') {
  const timber = logs();
  obstacles.push(...timber);
  const deck = (dx, s) =>
    timber.some((log) => Math.abs(log.x - road(s) - dx) < log.w / 2 && Math.abs(log.s - s) < log.d / 2);
  for (const [s, a] of [
    [639.1, 1],
    [649.1, -1],
    [657.1, 0],
  ]) {
    assert.ok(!deck(a, s));
    assert.ok(deck(a === 1 ? -1 : 1, s));
    assert.ok(ground(road(s) + a, s) < r.waterAt(road(s) + a, s));
  }
  const depth = (a, s) => r.depth(road(s) + a, s, ground(road(s) + a, s));
  assert.ok(depth(0, 769) < 0.7);
  assert.ok(depth(-5, 769) > 1.5);
  assert.equal(r.surface(road(769) - 5, 769), S.SoftBed);
  assert.equal(r.surface(road(273), 273), S.Rock);
  assert.ok(ground(road(377), 377) - ground(road(379), 379) > 3);
  assert.ok(ground(road(377) + r.fork(377), 377) < ground(road(377), 377));
} else {
  assert.ok(ground(road(48), 48) - ground(road(22), 22) > 12);
  assert.ok(ground(road(268), 268) - ground(road(268) + r.fork(268), 268) > 6);
  assert.equal(r.surface(road(187), 187), S.Sand);
  assert.equal(r.surface(road(30), 30), S.Rock);
  assert.equal(r.waterAt(0, 0), null);
  assert.ok(r.fork(480) < -10 && r.fork(575) > 9);
}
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
for (const stop of [...r.stages.map((h) => h.stop), r.end]) {
  for (const reverse of [true, false]) {
    const slots = r.clearing(stop, reverse);
    for (const [i, [s, side]] of slots.entries()) {
      assert.ok(Math.abs(ground(road(s) + side, s) - ground(road(s), s)) < 0.1);
      assert.equal(r.waterAt(road(s) + side, s), null);
      for (const [z, a] of slots.slice(0, i)) assert.ok(Math.abs(z - s) > 6.5 || Math.abs(a - side) > 2.65);
    }
    const c = create(R, obstacles, 'ranger', stop, 0, null, reverse ? trip : null);
    assert.ok(c.vehicle.up().y > 0.995);
    assert.equal(c.depth, 0);
    assert.ok(c.tyres.every((w) => w.contact));
    c.towQuad();
    assert.ok(!c.trailer.tipped);
    assert.ok(Math.cos(c.yaw) * (reverse ? -1 : 1) > 0.99);
    c.physics.free();
  }
}
console.log(
  r.name,
  'terrain, forks, checkpoint order, finish, six convoy places, stationary truck and trailer starts in both directions passed',
);
