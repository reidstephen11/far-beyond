// Fast checks for the scoreboard on each track, including all three Glasshouse finishes.
// Run with TRACK=glasshouse (or tasmania or wire) node_modules/.bin/vite-node challenges/courses.mjs.
import assert from 'node:assert/strict';
globalThis.location = { pathname: '/', search: '?track=' + process.env.TRACK };
const { challenges, tracker, splits, rations } = await import('./challenge.js');
const { points, track } = await import('./track.js');
const { glass, ends, line } = await import('../glasshouse/route.js');
const { progress } = await import('../glasshouse/course.js');
const { tas } = await import('../tasmania/route.js');
const memory = new Map();
const store = { getItem: (k) => memory.get(k), setItem: (k, v) => memory.set(k, v) };
const atStart = () => ({
  phase: 'ready',
  time: 0,
  s: 10,
  x: 0,
  retryAt: 10,
  jack: {},
  vehicle: {
    condition: { engine: 1, tyres: [1, 1, 1, 1] },
    transfer: { mode: '4H' },
    differentials: {},
    up: () => ({ y: 1 }),
  },
});
assert.equal(points[0][0], 10);
assert.equal(points[0][1], tas ? 'Tea Tree Dip' : glass ? 'The cutting' : 'Paperbark Crossing');
assert.equal(splits.length, points.length);
for (const def of Object.values(challenges)) {
  const run = tracker(def, 'shortie', store);
  for (const repeat of [false, true]) {
    for (const b of glass ? [0, 1, 2] : [0]) {
      const c = atStart();
      run.update(c);
      assert.ok(run.hud(c).tip);
      if (def.id === 'fumes') assert.equal(c.vehicle.condition.fuel, rations.shortie);
      c.phase = 'driving';
      for (const [s] of splits.slice(0, -1)) {
        c.s = s;
        c.x = glass ? line(s, b) : 0;
        c.time += 10;
        assert.equal(run.update(c).kind, 'split');
      }
      c.time += 10 + b + (repeat ? 1 : 0);
      if (glass) {
        c.s = ends[b];
        c.x = line(c.s, b);
        const free = { ...c, stopAtLookout: false };
        progress(free);
        assert.equal(free.phase, 'driving');
        progress(c);
      } else c.phase = 'finished';
      const event = run.update(c);
      assert.equal(event.kind, 'finish');
      assert.equal(event.newBest, !repeat);
      assert.equal(run.best.time, 10 * splits.length + b);
      assert.equal(run.update(c), null);
    }
  }
  const retry = { ...atStart(), retries: 1, retryAt: points[1][0], s: points[1][0] };
  run.update(retry);
  assert.equal(run.hud(retry).note, 'not counted');
  assert.equal(run.hud(retry).tip, '');
}
assert.equal(memory.size, Object.keys(challenges).length * (glass ? 3 : 1));
assert.ok(
  memory.has('far-beyond-challenge-' + (tas ? 'tasmania-' : glass ? 'glasshouse-0-' : '') + 'hutrun-shortie'),
);
console.log(track, memory.size, 'separate records, splits, retries, and repeat attempts passed');
