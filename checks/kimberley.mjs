// Run via vite-node. Checks the Kimberley's ground, water, starting places, finds, map and scores. No driving.
import assert from 'node:assert/strict';
globalThis.location = { pathname: '/', search: '?track=kimberley' };
const { country: r, expedition } = await import('../expeditions/route.js');
const { ground: mesh } = await import('../kimberley/grid.js');
const { out } = await import('../kimberley/terrain.js');
const { ground } = await import('../crossing/drive.js');
const { returnTrip } = await import('../crossing/return.js');
const { reservePlace } = await import('../crossing/retry.js');
const { challenges, tracker, splits, requested } = await import('../challenges/challenge.js');
const { course } = await import('../challenges/track.js');

assert.equal(r, expedition);
assert.equal(course(), 'kimberley');
assert.equal(returnTrip(new URLSearchParams('direction=reverse')), null);

const g = mesh();
assert.ok(g.position.every(Number.isFinite) && g.normal.every(Number.isFinite));
// The height everything is placed at must be the height of the triangle that is drawn and driven on.
for (let i = 0; i < g.index.length; i += 3 * 977) {
  const [a, b, c] = [0, 1, 2].map((k) => 3 * g.index[i + k]);
  const at = (axis) => 0.25 * g.position[a + axis] + 0.4 * g.position[b + axis] + 0.35 * g.position[c + axis];
  assert.ok(Math.abs(ground(at(0), -at(2)) - at(1)) < 0.001, 'Ground height at ' + at(0) + ', ' + -at(2));
}

// The layout: how much water has to be crossed to get from the camp to each place, walking the ground a
// metre at a time. This is about the choices on offer, not about what a truck can climb or wade.
const R = 214,
  n = 2 * R + 1,
  cell = (x, s) => Math.round(x + R) * n + Math.round(s + R);
const high = new Float32Array(n * n),
  wet = new Float32Array(n * n);
for (let i = 0; i < n; i++)
  for (let j = 0; j < n; j++) {
    const x = i - R,
      s = j - R,
      k = i * n + j;
    high[k] = ground(x, s);
    wet[k] = out(x, s) > r.fence ? Infinity : r.depth(x, s, high[k]);
  }
/** The shallowest way to everywhere: the deepest water met on it, and where that was. */
function shallowest(closed) {
  const best = new Float32Array(n * n).fill(Infinity),
    where = new Int32Array(n * n).fill(-1),
    queue = Array.from({ length: 200 }, () => []);
  const start = cell(r.camp.x, r.camp.s);
  best[start] = 0;
  queue[0].push(start);
  for (let level = 0; level < queue.length; level++)
    while (queue[level].length) {
      const k = queue[level].pop();
      if (Math.floor(best[k] * 100) < level) continue;
      for (const [a, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const i = Math.floor(k / n) + a,
          j = (k % n) + b,
          to = i * n + j;
        if (i < 0 || j < 0 || i >= n || j >= n || Math.abs(high[to] - high[k]) > 0.6) continue;
        if (closed.some(([x, s]) => Math.hypot(i - R - x, j - R - s) < 13)) continue;
        const depth = Math.max(best[k], wet[to]);
        if (depth >= best[to] || depth >= 1.99) continue;
        best[to] = depth;
        where[to] = wet[to] >= best[k] ? to : where[k];
        queue[Math.floor(depth * 100)].push(to);
      }
    }
  return { best, where };
}
const open = shallowest([]);
for (const p of r.places) {
  const depth = open.best[cell(p.x, p.s)];
  assert.ok(depth < 0.6, p.name + ' lies behind ' + depth.toFixed(2) + ' m of water');
}
// Close each way over in turn. There must be several, a good way apart.
const over = r.places.find((p) => p.id === 'west-bank'),
  ways = [];
while (ways.length < 9) {
  const { best, where } = shallowest(ways);
  const k = cell(over.x, over.s);
  if (best[k] > 0.75) break;
  ways.push([Math.floor(where[k] / n) - R, (where[k] % n) - R]);
}
assert.ok(ways.length >= 5, 'Only ' + ways.length + ' ways over the river');
// Pointing the bonnet at the far camp and holding the throttle is not one of them.
let straight = 0;
for (let t = 0; t <= 1; t += 0.002) {
  const x = r.camp.x + (r.range.x - r.camp.x) * t,
    s = r.camp.s + (r.range.s - r.camp.s) * t;
  straight = Math.max(straight, r.depth(x, s, ground(x, s)));
}
assert.ok(straight > 1);

assert.equal(r.finds.length, 7);
assert.equal(new Set(r.places.map((p) => p.stop)).size, r.places.length);
for (const p of r.places) {
  const spots = r.clearing(p.stop);
  assert.equal(spots.length, 6);
  for (const [i, [s, x]] of spots.entries()) {
    assert.ok(r.contains(x, s));
    assert.equal(r.nearest(x, s), p, p.id + ' place ' + i + ' faces another place');
    assert.ok(r.depth(x, s, ground(x, s)) < 0.1, p.id + ' place ' + i + ' is under water');
    for (const [j, [s2, x2]] of spots.entries())
      if (j !== i)
        assert.ok(!r.sideBySide(p.stop, [s, x], { s: s2, x: x2 }), p.id + ' ' + i + ' touches ' + j);
  }
  const parked = [{ seat: 1, s: spots[0][0], x: spots[0][1] }];
  const spot = reservePlace(spots, 0, parked, (q) => q && !parked.some((o) => r.sideBySide(p.stop, q, o)));
  assert.ok(spot && spot !== spots[0]);
}

const truck = () => ({
  phase: 'ready',
  time: 0,
  s: 0,
  x: 0,
  retryAt: r.home,
  jack: {},
  vehicle: {
    condition: { engine: 1, tyres: [1, 1, 1, 1] },
    transfer: { mode: '4H' },
    differentials: {},
    up: () => ({ y: 1 }),
  },
});
const visit = (c, a) => {
  [c.x, c.s] = a.flag;
  c.time += 10;
  r.progress(c);
};
// Free play: every place counts once and the drive never ends by itself.
const free = truck();
free.phase = 'driving';
for (const a of r.areas) {
  visit(free, a);
  assert.ok(!free.reason, a.id + ' is out of bounds');
  assert.equal(free.retryAt, a.stop);
}
visit(free, r.areas[1]);
assert.equal(r.visited(free.found).length, 7);
assert.equal(free.phase, 'driving');
free.x = -400;
r.progress(free);
assert.match(free.reason, /ranges/);
const rolled = truck();
rolled.vehicle.up = () => ({ y: 0.1 });
visit(rolled, r.areas[1]);
assert.ok(!rolled.found);

// Timed runs: any three finds in any order, then the far camp.
const memory = new Map();
const store = { getItem: (k) => memory.get(k), setItem: (k, v) => memory.set(k, v) };
assert.equal(splits.length, r.target + 1);
for (const order of [
  [0, 1, 2],
  [6, 3, 5],
]) {
  const run = tracker(challenges.hutrun, 'shortie', store);
  const c = truck();
  run.update(c);
  assert.ok(c.timed);
  c.phase = 'driving';
  for (const [i, k] of order.entries()) {
    if (i === r.target - 1) {
      visit(c, r.range);
      assert.equal(c.phase, 'driving', 'Two finds are not enough');
      assert.equal(run.update(c), null);
    }
    visit(c, r.finds[k]);
    assert.equal(run.update(c)?.kind, 'split');
  }
  visit(c, r.range);
  assert.equal(c.phase, 'finished');
  assert.equal(run.update(c).kind, 'finish');
  assert.equal(run.best.time, 50);
}
for (const def of Object.values(challenges))
  assert.equal(requested(new URLSearchParams('track=kimberley'), def.id).id, def.id);
console.log(
  'The Kimberley:',
  g.index.length / 3,
  'triangles,',
  ways.length,
  'ways over the river,',
  6 * r.places.length,
  'starting places, finds and scores passed',
);
