// Run via vite-node. Checks Quandong Station's ground, starting places, flags and scores. No driving.
import assert from 'node:assert/strict';
globalThis.location = { pathname: '/', search: '?track=flinders' };
const { country: r, expedition } = await import('../expeditions/route.js');
const { ground: mesh } = await import('../flinders/grid.js');
const { ground } = await import('../crossing/drive.js');
const { returnTrip } = await import('../crossing/return.js');
const { reservePlace } = await import('../crossing/retry.js');
const { challenges, tracker, splits, requested } = await import('../challenges/challenge.js');
const { course } = await import('../challenges/track.js');

assert.equal(r, expedition);
assert.equal(course(), 'flinders');
// Any old link with a direction still opens the track, as there is no way round to reverse.
assert.equal(returnTrip(new URLSearchParams('direction=reverse')), null);

const g = mesh();
assert.ok(g.position.every(Number.isFinite) && g.normal.every(Number.isFinite));
let largest = 0;
for (const i of g.index) largest = Math.max(largest, i);
assert.ok(largest < g.position.length / 3);
// The height everything is placed at must be the height of the triangle that is drawn and driven on.
for (let i = 0; i < g.index.length; i += 3 * 977) {
  const [a, b, c] = [0, 1, 2].map((k) => 3 * g.index[i + k]);
  const at = (axis) => 0.25 * g.position[a + axis] + 0.4 * g.position[b + axis] + 0.35 * g.position[c + axis];
  assert.ok(Math.abs(ground(at(0), -at(2)) - at(1)) < 0.001, 'Ground height at ' + at(0) + ', ' + -at(2));
}

// Simpler ground for distant tiles covers the same area, faces up and meets its neighbours without a gap.
const outline = (index, { start, count }, box) => {
  const p = g.position,
    edges = new Set();
  let area = 0;
  for (let i = start; i < start + count; i += 3) {
    const t = [index[i], index[i + 1], index[i + 2]],
      [a, b, c] = t.map((v) => 3 * v);
    const up = (p[c] - p[a]) * (p[b + 2] - p[a + 2]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]);
    assert.ok(up > 0);
    area += up;
    t.forEach((v, k) => {
      const w = t[(k + 1) % 3];
      if ([0, 2].some((axis) => box[axis].some((at) => p[3 * v + axis] === at && p[3 * w + axis] === at)))
        edges.add(v + ',' + w);
    });
  }
  return { area, edges: [...edges].sort().join(' ') };
};
for (const part of g.parts) {
  const box = { 0: [Infinity, -Infinity], 2: [Infinity, -Infinity] };
  for (let i = part.start; i < part.start + part.count; i++)
    for (const axis of [0, 2]) {
      const v = g.position[3 * g.index[i] + axis];
      box[axis] = [Math.min(box[axis][0], v), Math.max(box[axis][1], v)];
    }
  const full = outline(g.index, part, box);
  part.far.forEach((far, i) => {
    const simple = outline(g.coarse[i], far, box);
    assert.ok(Math.abs(simple.area - full.area) < 0.01);
    assert.equal(simple.edges, full.edges, 'A distant tile of ground leaves a gap');
  });
}

assert.equal(r.areas.length, 10);
assert.equal(
  new Set(r.places.map((p) => p.stop)).size,
  r.places.length,
  'Each area needs its own retry number',
);
for (const p of r.places) {
  const h = (p.heading * Math.PI) / 180,
    spots = r.clearing(p.stop);
  assert.equal(spots.length, 6);
  for (const [i, [s, x]] of spots.entries()) {
    assert.ok(r.contains(x, s));
    assert.equal(r.nearest(x, s).stop, p.stop);
    assert.equal(r.nearest(x, s), p, p.id + ' place ' + i + ' faces another area');
    const water = r.waterAt(x, s);
    assert.ok(water == null || water < ground(x, s) + 0.1, p.id + ' place ' + i + ' is under water');
    // Wheels a truck's length and width apart sit on nearly level ground.
    const feet = [-1.4, 1.4].flatMap((v) =>
      [-0.75, 0.75].map((u) =>
        ground(x + v * Math.sin(h) + u * Math.cos(h), s + v * Math.cos(h) - u * Math.sin(h)),
      ),
    );
    const slope = Math.max(...feet) - Math.min(...feet);
    assert.ok(slope < 0.75, p.id + ' place ' + i + ' slopes ' + slope.toFixed(2));
    for (const [j, [s2, x2]] of spots.entries())
      if (j !== i)
        assert.ok(!r.sideBySide(p.stop, [s, x], { s: s2, x: x2 }), p.id + ' ' + i + ' touches ' + j);
  }
  // Two retries at once never share a place, and a parked truck's place is skipped.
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
const camp = (c) => {
  [c.x, c.s] = [r.camp.x, r.camp.s];
  c.time += 10;
  r.progress(c);
};
// Free play: all ten flags count once and the drive never ends by itself.
const free = truck();
free.phase = 'driving';
for (const a of r.areas) {
  visit(free, a);
  assert.ok(!free.reason, a.id + ' flag is out of bounds');
  assert.equal(free.retryAt, a.stop);
}
visit(free, r.areas[0]);
camp(free);
assert.equal(r.visited(free.found).length, 10);
assert.equal(free.phase, 'driving');
free.x = r.fence + 1;
r.progress(free);
assert.match(free.reason, /fence/);
// A truck on its roof doesn't collect a flag.
const rolled = truck();
rolled.vehicle.up = () => ({ y: 0.1 });
visit(rolled, r.areas[0]);
assert.ok(!rolled.found);

// Laps of the circuit count only when every part is driven in order.
const { place, length, clock } = await import('../flinders/circuit.js');
const racer = truck();
racer.phase = 'driving';
const drive = (c, from, to) => {
  for (let l = from; l <= to; l += 3) {
    ({ x: c.x, s: c.s } = place(l));
    c.time += 0.2;
    r.progress(c);
    assert.ok(!c.reason);
  }
};
[racer.s, racer.x] = r.clearing(r.circuit.stop)[5];
r.progress(racer);
drive(racer, -8, 3);
assert.equal(racer.race.laps, 0);
assert.equal(racer.retryAt, r.circuit.stop);
drive(racer, 6, length + 3);
assert.equal(racer.race.laps, 1);
assert.ok(Math.abs(racer.race.last - (length / 3) * 0.2) < 0.5);
// Retry part way round goes back to the last marker, behind it and facing along the track.
drive(racer, 6, length * 0.4);
assert.equal(racer.retryAt, r.circuit.stop + 3);
const spots = r.clearing(racer.retryAt);
assert.equal(new Set(spots.map(String)).size, 6);
const kept = clock(racer);
const again = { ...truck(), phase: 'driving', retryAt: racer.retryAt };
again.race = { ...racer.race, base: racer.race.base + racer.time };
assert.equal(clock(again), kept);
drive(again, length * 0.36, length + 3);
assert.equal(again.race.laps, 2);
// Cutting across to the far side, or driving round backwards, earns nothing.
drive(again, 6, length * 0.2);
drive(again, length * 0.7, length + 3);
assert.equal(again.race.laps, 2);
assert.ok(again.race.cut);
for (let l = length; l > -length; l -= 3) {
  ({ x: again.x, s: again.s } = place(l));
  r.progress(again);
}
assert.equal(again.race.laps, 2);

// Timed runs: any five flags in any order, then camp.
const memory = new Map();
const store = { getItem: (k) => memory.get(k), setItem: (k, v) => memory.set(k, v) };
assert.equal(splits.length, 6);
assert.equal(Object.keys(challenges).length, 11);
for (const order of [
  [0, 1, 2, 3, 4],
  [9, 3, 7, 0, 5],
]) {
  const run = tracker(challenges.hutrun, 'shortie', store);
  const c = truck();
  run.update(c);
  assert.ok(c.timed);
  c.phase = 'driving';
  for (const [n, i] of order.entries()) {
    if (n === 4) {
      camp(c);
      assert.equal(c.phase, 'driving', 'Four flags are not enough');
      assert.equal(run.update(c), null);
    }
    visit(c, r.areas[i]);
    assert.equal(run.update(c)?.kind, 'split');
  }
  camp(c);
  assert.equal(c.phase, 'finished');
  assert.equal(run.update(c).kind, 'finish');
  assert.equal(run.best.time, 70);
}
for (const def of Object.values(challenges))
  assert.equal(requested(new URLSearchParams('track=flinders'), def.id).id, def.id);
// Batches show every copy until the first frame, then only those in view, each in one shape.
{
  const T = await import('three');
  const { crowd } = await import('../flinders/crowd.js');
  const scene = new T.Scene(),
    full = new T.IcosahedronGeometry(1, 2),
    plain = new T.IcosahedronGeometry(1, 0);
  const mesh = new T.InstancedMesh(full, new T.MeshBasicMaterial(), 3);
  [-5, -50, 20].forEach((z, i) => {
    mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(0, 0, z));
    mesh.setColorAt(i, new T.Color(i / 4, 0, 0));
  });
  scene.add(mesh);
  const update = crowd(mesh, [
    [full, 16],
    [plain, Infinity],
  ]);
  const far = scene.children[1],
    camera = new T.PerspectiveCamera();
  assert.deepEqual([mesh.count, far.count], [3, 0]);
  const at = (batch) => [batch.count, batch.instanceMatrix.array[14], batch.instanceColor.array[0]];
  update(camera);
  assert.deepEqual(
    [at(mesh), at(far)],
    [
      [1, -5, 0],
      [1, -50, 0.25],
    ],
  );
  camera.rotation.y = Math.PI;
  update(camera);
  assert.ok(!mesh.visible);
  assert.deepEqual(at(far), [1, 20, 0.5]);
}
console.log(
  'Quandong Station:',
  g.index.length / 3,
  'triangles,',
  6 * r.places.length,
  'starting places, flags, laps and scores passed',
);
