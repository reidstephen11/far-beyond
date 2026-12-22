// Run via vite-node with TRACK=cape and TRACK=moab. No throttle or automatic driver.
import assert from 'node:assert/strict';
const id = process.env.TRACK;
assert.ok(['cape', 'moab'].includes(id));
const params = new URLSearchParams({ track: process.env.TRACK });
if (process.env.OBSTACLE) params.set('obstacle', process.env.OBSTACLE);
globalThis.location = { pathname: '/', search: '?' + params };
const { expedition: r } = await import('../expeditions/route.js');
const { staged, ground, road } = await import('../crossing/drive.js');
const { terrain, surfaceHeight } = await import('../expeditions/land.js');
const { logs, packing, supports } = await import('../expeditions/creeks.js');
const { course } = await import('../challenges/track.js');
const { returnTrip } = await import('../crossing/return.js');
const { init, create } = await import('../crossing/simulation.js');
const { SurfaceId: S } = await import('../src/data/surfaces.ts');
const trip = returnTrip(new URLSearchParams('direction=reverse'));
assert.equal(staged, r);
const climb = process.env.OBSTACLE ?? 'hells-gate';
assert.equal(course(), id === 'cape' ? id : 'moab-' + climb);
const g = terrain(r);
const pos = g.attributes.position.array;
assert.ok(pos.every(Number.isFinite));
const obstacles = [{ terrain: true, points: pos, indices: g.index.array }];
const height = surfaceHeight(g);
// Interior points of both triangle orientations, including the fork and
// the widely spaced outer banks, must give the actual rendered height.
for (let i = 0; i < g.index.count; i += 3 * 271) {
  const point = (axis) =>
    [0.25, 0.4, 0.35].reduce((v, w, k) => v + w * pos[3 * g.index.array[i + k] + axis], 0);
  assert.ok(Math.abs(height(point(0), -point(2)) - point(1)) < 0.00001);
}
if (id === 'cape') {
  const timber = logs(),
    fill = packing(),
    frame = supports(height);
  obstacles.push(...timber, ...fill, ...frame);
  const { from, to, half, holes } = r.bridge;
  const beams = frame.filter((p) => p.part === 'beam');
  for (const pile of frame.filter((p) => p.part === 'pile')) {
    assert.ok(pile.from.y < height(pile.from.x, -pile.from.z), 'Pile foot in the ground');
    assert.ok(beams.some((b) => Math.abs(b.s - pile.s) < 0.01 && pile.to.y > b.y - b.r));
  }
  for (const log of timber) {
    const ends = [log.s - log.d / 2, log.s + log.d / 2];
    // Every log rests on at least one bank. One cut short at a hole reaches past the last
    // of the solid ground only with a trestle under it.
    assert.ok(ends.includes(from) || ends.includes(to));
    for (const s of ends)
      if (s === from || s === to) assert.ok(height(log.x, s) >= log.y - log.h / 2, 'Log end on the bank');
  }
  const solid = (dx, s) =>
    [...timber, ...fill].some((p) => Math.abs(p.x - road(s) - dx) < p.w / 2 && Math.abs(p.s - s) < p.d / 2);
  for (const [lo, hi, l, right] of holes) {
    for (let s = from + lo + 0.1; s < from + hi; s += 0.2)
      for (let a = Math.max(l, -half) + 0.05; a < Math.min(right, half); a += 0.05) {
        assert.ok(!solid(a, s), 'Hole blocked');
        assert.ok(!beams.some((b) => Math.abs(b.s - s) < b.r));
      }
    const s = from + (lo + hi) / 2;
    assert.ok(solid(l < -1 ? 1 : -1, s));
    assert.ok(
      ground(road(s) + (Math.max(l, -half) + Math.min(right, half)) / 2, s) < -1.5,
      'Hole over the gully',
    );
  }
  // Away from the holes the deck is unbroken from edge to edge.
  for (let s = from + 0.05; s < to; s += 0.1)
    for (let a = 0.05 - half; a < half; a += 0.1)
      if (!holes.some(([lo, hi, l, h]) => s - from > lo && s - from < hi && a > l && a < h))
        assert.ok(solid(a, s), 'Unplanned hole');
  const depth = (a, s) => r.depth(road(s) + a, s, ground(road(s) + a, s));
  assert.ok(depth(0, 769) < 0.7);
  assert.ok(depth(-5, 769) > 1.5);
  assert.equal(r.surface(road(769) - 5, 769), S.SoftBed);
  assert.equal(r.surface(road(273), 273), S.Rock);
  assert.ok(ground(road(377), 377) - ground(road(379), 379) > 2.8);
  assert.ok(ground(road(377) + r.fork(377), 377) < ground(road(377), 377));
  // Follow the actual triangles down both Wrangler wheel tracks. The steep
  // entry should run out into shallow mud without a second bank at its foot.
  const { jeepTuning } = await import('../src/data/jeep.ts');
  const chute = (a, s) => height(road(s) + a, s);
  for (const a of [0, ...jeepTuning.wheels.filter((w) => w.front).map((w) => w.x)]) {
    assert.ok(chute(a, 377) - chute(a, 379) > 2.8);
    let lowest = Infinity;
    for (let s = 378; s <= 384; s += 0.1) {
      const y = chute(a, s);
      lowest = Math.min(lowest, y);
      assert.ok(y - lowest < 0.06, 'Uphill kick below the drop');
      if (s < 380.5) continue;
      const water = r.waterAt(road(s) + a, s) - y;
      assert.ok(water > 0 && water < 0.4);
      assert.equal(r.surface(road(s) + a, s), S.SoftBed);
    }
  }
  for (const side of [-1, 1]) {
    for (const s of [380, 381, 382, 383, 384]) {
      assert.ok(chute(side * 1, s) - chute(0, s) < 0.12);
      assert.ok(chute(side * 2.1, s) - chute(0, s) > 3);
    }
    assert.ok(depth(side * 2.1, 388) > 0.5);
  }
  assert.ok(depth(0, 389) > 0.5 && depth(0, 395) < 0.05);
} else {
  assert.equal(r.stages.length, 1);
  assert.equal(r.obstacle.id, climb);
  assert.equal(r.surface(road(10), 10), S.Sand);
  assert.equal(r.surface(road(30), 30), S.Rock);
  assert.equal(r.waterAt(0, 0), null);
  const patina = g.attributes.patina;
  for (const s of [30, ...r.features]) {
    const row = 56 + Math.round((r.end + 16 - s) / 0.08);
    const middle = row * (g.parameters.widthSegments + 1) + g.parameters.widthSegments / 2;
    for (const side of [-1, 1]) {
      const mark = Array.from({ length: 21 }, (_, k) => patina.getX(middle + side * k));
      const peak = Math.max(...mark);
      const offset = mark.indexOf(peak) * 0.07;
      assert.ok(peak > 0.5 && offset > 0.55 && offset < 1.12);
      assert.ok(mark[0] < 0.05 && mark.filter((v) => v >= peak / 2).length * 0.07 < 0.5);
    }
  }
  const elevation = (s, offset = 0) => ground(road(s) + offset, s);
  if (climb === 'hells-gate') {
    assert.ok(elevation(r.end) > 23);
    assert.ok(elevation(57) - elevation(54) > 2.2);
    assert.ok(elevation(53, 1.8) - elevation(53) > 2.2);
  } else {
    // The old right-hand bypass must meet a broken shelf, even 5 m out.
    for (const a of [4, 4.5, 5]) {
      const rises = Array.from(
        { length: 100 },
        (_, i) => elevation(26.8 + i / 10, a) - elevation(26 + i / 10, a),
      );
      assert.ok(Math.max(...rises) > 1.2);
    }
    for (const [s, a] of [
      [24.8, 0.24],
      [30.1, -0.32],
      [35.4, 0.25],
    ]) {
      assert.ok(elevation(s + 1.65, a) - elevation(s, a) > 1.25);
      assert.ok(elevation(s, 1.22) - elevation(s, a) > 0.7);
    }
  }
  const { bushes } = await import('../expeditions/sandstone.js');
  const plants = bushes(g);
  assert.ok(plants.length > 50);
  for (const { i, x, y, s } of plants) {
    assert.equal(pos[i * 3], x);
    assert.equal(pos[i * 3 + 1], y);
    assert.equal(pos[i * 3 + 2], -s);
    assert.equal(Math.floor(i / (g.parameters.widthSegments + 1)) % 4, 0);
  }
  console.log(climb, plants.length, 'plant roots on shared terrain vertices');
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
    // The finish is a start only on the return journey.
    if ((reverse && stop === 10) || (!reverse && stop === r.end)) continue;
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
    c.towBoat();
    assert.ok(!c.trailer.tipped);
    assert.ok(Math.cos(c.yaw) * (reverse ? -1 : 1) > 0.99);
    c.physics.free();
  }
}
console.log(
  r.name,
  'terrain, checkpoint order, finish, six convoy places, stationary truck and trailer starts in both directions passed',
);
