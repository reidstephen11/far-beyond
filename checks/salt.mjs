// Run via vite-node. Checks Lake Reckoning's ground, crossings, salt, starting places, finds and scores.
// The driving at the end only looks at which way the salt and the river push a truck, not at difficulty.
import assert from 'node:assert/strict';
globalThis.location = { pathname: '/', search: '?track=salt' };
const { country: r, expedition } = await import('../expeditions/route.js');
const { ground: mesh } = await import('../salt/grid.js');
const { out, shore, weakAt } = await import('../salt/terrain.js');
const { islands, landings } = await import('../salt/plan.js');
const { ground } = await import('../crossing/drive.js');
const { returnTrip } = await import('../crossing/return.js');
const { reservePlace } = await import('../crossing/retry.js');
const { challenges, tracker, splits, requested } = await import('../challenges/challenge.js');
const { course } = await import('../challenges/track.js');
const sim = await import('../crossing/simulation.js');

assert.equal(r, expedition);
assert.equal(course(), 'salt');
assert.equal(returnTrip(new URLSearchParams('direction=reverse')), null);

const g = mesh();
assert.ok(g.position.every(Number.isFinite) && g.normal.every(Number.isFinite));
// The height everything is placed at must be the height of the triangle that is drawn and driven on.
for (let i = 0; i < g.index.length; i += 3 * 977) {
  const [a, b, c] = [0, 1, 2].map((k) => 3 * g.index[i + k]);
  const at = (axis) => 0.25 * g.position[a + axis] + 0.4 * g.position[b + axis] + 0.35 * g.position[c + axis];
  assert.ok(Math.abs(ground(at(0), -at(2)) - at(1)) < 0.001, 'Ground height at ' + at(0) + ', ' + -at(2));
}

// The layout, walking the ground two metres at a time. This is about the choices on offer, not about what a
// truck can climb or wade.
const R = 338,
  STEP = 2,
  n = R + 1,
  cell = (x, s) => Math.round((x + R) / STEP) * n + Math.round((s + R) / STEP);
/** Where a square is. */
const at = (k) => [Math.floor(k / n) * STEP - R, (k % n) * STEP - R];
const high = new Float32Array(n * n),
  wet = new Float32Array(n * n),
  soft = new Float32Array(n * n);
for (let i = 0; i < n; i++)
  for (let j = 0; j < n; j++) {
    const k = i * n + j,
      [x, s] = at(k);
    high[k] = ground(x, s);
    wet[k] = out(x, s) > r.fence ? Infinity : r.depth(x, s, high[k]);
    soft[k] = out(x, s) > r.fence ? Infinity : weakAt(x, s) + (wet[k] > 0.3 && s > 0 ? 1 : 0);
  }
/** The way to everywhere with the lowest worst point, and where that worst point was. */
function easiest(from, cost, limit, closed = []) {
  const best = new Float32Array(n * n).fill(Infinity),
    where = new Int32Array(n * n).fill(-1),
    queue = Array.from({ length: Math.ceil(limit * 100) }, () => []);
  const start = cell(from.x, from.s);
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
        if (i < 0 || j < 0 || i >= n || j >= n || Math.abs(high[to] - high[k]) > 1) continue;
        if (closed.some(([x, s]) => Math.hypot(at(to)[0] - x, at(to)[1] - s) < 13)) continue;
        const worst = Math.max(best[k], cost[to]);
        if (worst >= best[to] || worst >= limit - 0.01) continue;
        best[to] = worst;
        where[to] = cost[to] >= best[k] ? to : where[k];
        queue[Math.floor(worst * 100)].push(to);
      }
    }
  return { best, where };
}
const open = easiest(r.camp, wet, 2);
// The same, keeping off the wettest salt, which reaches round the mouth of the river.
const firm = wet.map((d, k) => (soft[k] > 0.8 ? Infinity : d));
for (const p of r.places) {
  const depth = open.best[cell(p.x, p.s)];
  assert.ok(depth < 0.85, p.name + ' lies behind ' + depth.toFixed(2) + ' m of water');
}
// Close each way over in turn. There must be several, a good way apart.
const ways = [],
  north = r.places.find((p) => p.id === 'north-shore');
while (ways.length < 9) {
  const { best, where } = easiest(r.camp, firm, 2, ways);
  const k = cell(north.x, north.s);
  if (!(best[k] < 0.95)) break;
  ways.push(at(where[k]));
  if (process.env.LOOK) console.log(best[k].toFixed(2), ways.at(-1));
}
assert.ok(ways.length >= 3, 'Only ' + ways.length + ' ways over the river');
// Nobody gets round the river on firm ground, and pointing the bonnet at Far Camp finds deep water.
assert.ok(easiest(r.camp, firm, 2).best[cell(north.x, north.s)] > 0.45);
let straight = 0;
for (let t = 0; t <= 1; t += 0.002) {
  const x = r.camp.x + (r.range.x - r.camp.x) * t,
    s = r.camp.s + (r.range.s - r.camp.s) * t;
  straight = Math.max(straight, r.depth(x, s, ground(x, s)));
}
assert.ok(straight > 1);
// Every island can be reached from the shore without meeting the very softest salt, and none of them without
// any soft salt at all.
const dry = easiest(north, soft, 1.2);
for (const p of [r.range, ...r.finds]) {
  if (shore(p.x, p.s) > 0) continue;
  const k = dry.best[cell(p.x, p.s)];
  assert.ok(k > 0.1 && k < 0.9, p.name + ' lies behind salt this weak: ' + k.toFixed(2));
}
assert.ok(islands.every((o) => weakAt(o.x, o.s) === 0));

assert.equal(r.finds.length, 7);
assert.equal(new Set(r.places.map((p) => p.stop)).size, r.places.length);
for (const p of r.places) {
  const spots = r.clearing(p.stop);
  assert.equal(spots.length, 6);
  for (const [i, [s, x]] of spots.entries()) {
    assert.ok(r.contains(x, s));
    assert.equal(r.nearest(x, s), p, p.id + ' place ' + i + ' faces another place');
    assert.ok(r.depth(x, s, ground(x, s)) < 0.02, p.id + ' place ' + i + ' is under water');
    assert.equal(weakAt(x, s), 0, p.id + ' place ' + i + ' is on salt');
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
assert.match(free.reason, /dunes|lake/);
// Firm ground past the river moves the retry place and nothing else.
for (const p of landings) {
  const c = truck();
  c.phase = 'driving';
  c.time = 10;
  [c.x, c.s] = [p.x, p.s];
  r.progress(c);
  assert.equal(c.retryAt, p.stop);
  assert.equal(c.found, 0);
}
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
  assert.equal(requested(new URLSearchParams('track=salt'), def.id).id, def.id);

// What the salt and the river do to a truck. No lines are driven.
const R3 = await sim.init();
const obstacles = [{ terrain: true, points: g.position, indices: g.index }];
function truckAt(x, s, heading, speed, id = 'shortie') {
  const c = sim.create(R3, obstacles, id, 10, 0),
    a = (heading * Math.PI) / 180;
  c.vehicle.teleport({ x, y: ground(x, s) + 0.74, z: -s, headingDeg: heading });
  c.vehicle.startEngine();
  c.vehicle.toggleRange();
  for (let i = 0; i < 40; i++) {
    c.vehicle.step({ throttle: 0, brake: 0, steer: 0, handbrake: true }, 1 / 60);
    c.physics.step();
    c.vehicle.postStep(1 / 60);
  }
  c.vehicle.body.setLinvel({ x: speed * Math.sin(a), y: 0, z: -speed * Math.cos(a) }, true);
  return c;
}
const drive = (c, seconds, input) => {
  for (let i = 0; i < seconds * 60 && !c.reason; i++) sim.step(c, input(i / 60));
  return Math.max(...c.vehicle.wheels.map((w) => w.bog));
};
const spot = [60, 60];
assert.ok(weakAt(...spot) > 0.1);
const fast = truckAt(...spot, 0, 12);
assert.ok(drive(fast, 5, () => ({ drive: 0.8 })) < 0.2, 'A fast truck sinks');
const parked = truckAt(...spot, 0, 0);
assert.ok(
  drive(parked, 40, (t) => ({ drive: t < 0.1 ? 0.05 : 0, hold: true })) > 0.95,
  'A parked truck stays up',
);
// Bogged to the axles is not the end of a drive. The recovery boards still get it out.
drive(parked, 10, () => ({ drive: 1 }));
assert.ok(!parked.reason, parked.reason);
sim.operate(parked, 'boards');
drive(parked, 8, () => ({ drive: 1 }));
assert.ok(parked.vehicle.speed > 4 && !parked.reason, 'The boards do not get a bogged truck out');
// Going slowly over weak salt bogs every size of truck, and full throttle does not creep out of the hole.
// The boards do, even when it bogs again a few metres past them.
for (const id of ['shortie', 'f150', 'willys']) {
  const c = truckAt(...spot, 0, 2, id);
  c.vehicle.env = { ...c.vehicle.env, crust: { ...c.vehicle.env.crust, weakAt: () => 0.8 } };
  drive(c, 15, () => ({ drive: c.vehicle.speed < 2 ? 0.7 : 0 }));
  const from = c.s;
  assert.ok(drive(c, 10, () => ({ drive: 1 })) > 0.95, id + ' crawls over weak salt');
  assert.ok(Math.abs(c.s - from) < 0.2, id + ' creeps along on its axles: ' + (c.s - from));
  for (let i = 0; i < 2; i++) {
    const at = c.s;
    if (!c.tools.planks.carried) assert.match(sim.operate(c, 'collect'), /Boards picked up/);
    sim.operate(c, 'boards');
    drive(c, 9, () => ({ drive: 1 }));
    assert.ok(c.s - at > 4 && !c.reason, id + ' stays bogged on its boards: ' + (c.s - at));
    drive(c, 25, () => ({ drive: 0, hold: true }));
  }
}
// On the weakest salt, tyres at 36 psi go through at a speed that carries tyres let down to 18.
const { setPressure } = await import('../src/sim/vehicle/tyrePressure.ts');
const [at36, at18] = [36, 18].map((psi) => {
  const c = truckAt(...spot, 0, 12);
  setPressure(c.vehicle.condition, psi);
  c.vehicle.env = { ...c.vehicle.env, crust: { ...c.vehicle.env.crust, weakAt: () => 1 } };
  return drive(c, 6, () => ({ drive: 1 }));
});
assert.ok(at36 > 0.9 && at18 < 0.4, 'Tyre pressure makes no difference on dark salt: ' + at36 + ', ' + at18);
const slow = truckAt(...spot, 0, 0);
assert.ok(drive(slow, 12, () => ({ drive: 0.35 })) > 0.6, 'A slow truck stays on top');
assert.ok(fast.speed ?? fast.vehicle.speed > 6);
// A wheel in the air has no salt to go through, whether the truck is jumping or on its roof.
for (const roof of [false, true]) {
  const c = truckAt(...spot, 0, 8),
    { body } = c.vehicle,
    p = body.translation();
  body.setTranslation({ x: p.x, y: p.y + (roof ? 1.5 : 3), z: p.z }, true);
  if (roof) body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true);
  assert.ok(drive(c, roof ? 1.5 : 0.5, () => ({ drive: 1 })) < 0.05, 'Wheels sink in the air');
}
const ford = truckAt(64, -232, 10, 2.5),
  before = ford.yaw;
drive(ford, 6, () => ({ drive: 0.8 }));
assert.ok(Math.abs(ford.yaw - before) > 0.17, 'The river leaves a truck pointing the way it was');

console.log(
  'Lake Reckoning:',
  g.index.length / 3,
  'triangles,',
  ways.length,
  'ways over the river,',
  6 * r.places.length,
  'starting places, finds, scores, salt and current passed',
);
