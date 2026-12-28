// Run via vite-node. Checks Buckley’s Hill: its ground, the starting places, how height is scored, the two
// flags, and that a spread of straight runs and winding lines all stop short of the top.
// The drives look for bugs and for a way to the top. Steve judges the difficulty.
import assert from 'node:assert/strict';
const memory = new Map();
globalThis.localStorage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) };
globalThis.location = { pathname: '/', search: '?track=buckleys' };
const T = await import('three');
const { country: r, expedition } = await import('../expeditions/route.js');
const { ground: mesh } = await import('../buckleys/grid.js');
const { ledges, half } = await import('../buckleys/plan.js');
const { beside, ledgeAt, rise } = await import('../buckleys/terrain.js');
const { rocks } = await import('../buckleys/rocks.js');
const { ground } = await import('../crossing/drive.js');
const { returnTrip } = await import('../crossing/return.js');
const { challenges, tracker, requested, unavailable, beats } = await import('../challenges/challenge.js');
const { spots } = await import('../challenges/height.js');
const { course } = await import('../challenges/track.js');
const sim = await import('../crossing/simulation.js');

assert.equal(r, expedition);
assert.equal(course(), 'buckleys');
assert.equal(returnTrip(new URLSearchParams('direction=reverse')), null);
const g = mesh();
assert.ok(g.position.every(Number.isFinite) && g.normal.every(Number.isFinite));
for (let i = 0; i < g.index.length; i += 3 * 977) {
  const [a, b, c] = [0, 1, 2].map((k) => 3 * g.index[i + k]);
  const at = (axis) => 0.25 * g.position[a + axis] + 0.4 * g.position[b + axis] + 0.35 * g.position[c + axis];
  assert.ok(Math.abs(ground(at(0), -at(2)) - at(1)) < 0.001, 'Ground height at ' + at(0) + ', ' + -at(2));
}
// The hill gets steeper all the way up.
for (let s = 5; s < 135; s += 5) assert.ok(rise(s + 5) - rise(s) > rise(s) - rise(s - 5), 'Eases at ' + s);
// Every ledge has ways up, and none sits straight above one in the ledge below.
ledges.forEach((l, i) => {
  assert.ok(l.ways.length >= 3, 'Ledge ' + i + ' has ' + l.ways.length + ' ways up');
  for (const w of l.ways)
    for (const v of ledges[i - 1]?.ways ?? [])
      assert.ok(Math.abs(w.x - v.x) > 1.2 || w.half < 2.6, 'Ledge ' + i + ' lines up at ' + w.x);
});
const starts = r.clearing(r.home);
assert.equal(starts.length, 6);
for (const [i, [s, x]] of starts.entries()) {
  assert.ok(Math.abs(ground(x, s)) < 0.12, 'Place ' + i + ' is not level');
  for (const [j, [s2, x2]] of starts.entries())
    if (j !== i) assert.ok(!r.sideBySide(r.home, [s, x], { s: s2, x: x2 }), i + ' touches ' + j);
}

// Scoring.
const store = globalThis.localStorage;
const truck = () => ({
  phase: 'driving',
  time: 0,
  s: 0,
  x: 0,
  retryAt: r.home,
  jack: {},
  banned: { ...r.banned },
  vehicle: {
    difficulty: 'assisted',
    transfer: { mode: '4H' },
    differentials: {},
    wheels: [1, 1, 1, 1].map(() => ({ contact: true })),
    up: () => ({ y: 1 }),
  },
});
const run = tracker(requested(new URLSearchParams('challenge=hutrun')), 'gq', store);
run.truck = 'GQ Patrol';
const wait = (c, seconds) => {
  let shown = null;
  for (let t = 0; t < seconds; t += 0.1) {
    c.time += 0.1;
    r.progress(c);
    shown = run.update(c) ?? shown;
  }
  return shown;
};
const go = (c, x, s) => {
  [c.x, c.s] = [x, s];
  return wait(c, 2);
};
const first = truck();
assert.ok(go(first, 2, 60), 'The result shows once the climb stops');
const top = first.high;
assert.ok(top > 15);
assert.equal(run.best.value, top);
assert.deepEqual([spots.mine.x, spots.mine.s], [2, 60]);
assert.equal(spots.highest, spots.mine);
// Rolling back down leaves the score and the flag at the highest point.
assert.equal(go(first, -5, 20), null);
assert.equal(first.high, top);
assert.deepEqual([spots.mine.x, spots.mine.s], [2, 60]);
// Upside down, the truck gains nothing.
first.vehicle.up = () => ({ y: -1 });
go(first, 2, 80);
assert.equal(first.high, top);
// A lower run changes nothing. A rollover keeps what had been reached, and ends the run.
const second = truck();
go(second, 0, 40);
assert.equal(run.best.value, top);
second.vehicle.up = () => ({ y: 1 });
go(second, 4, 70);
assert.ok(run.best.value > top);
second.jack.state = 'righting';
wait(second, 0.2);
second.jack.state = '';
go(second, 0, 90);
assert.ok(run.best.value < 40);
assert.ok(!run.counting(second));
// Another truck has a flag of its own. The highest flag stays with the higher of the two.
const other = tracker(challenges.hutrun, 'willys', store);
other.truck = 'Willys MB';
const third = truck();
other.update(third);
assert.equal(spots.mine, null);
[third.x, third.s] = [-6, 40];
for (let i = 0; i < 30; i++) {
  third.time += 0.1;
  r.progress(third);
  other.update(third);
}
assert.deepEqual([spots.mine.x, spots.mine.s], [-6, 40]);
assert.equal(spots.highest.truck, 'GQ Patrol');
assert.deepEqual([spots.highest.x, spots.highest.s], [4, 70]);
// Both are read back on the next visit.
const back = tracker(challenges.hutrun, 'willys', store);
back.update(truck());
assert.deepEqual([spots.mine.x, spots.mine.s], [-6, 40]);
assert.equal(JSON.parse(memory.get('far-beyond-buckleys-highest')).s, 70);
assert.ok(beats(challenges.hutrun, { value: 9, time: 90 }, { value: 8, time: 10 }));
const offered = Object.values(challenges).filter((def) => !unavailable({ def, vehicle: 'gq' }));
assert.deepEqual(offered.map((d) => d.id).sort(), ['boat', 'cv', 'highrange', 'hutrun', 'opendiffs']);
assert.ok(offered.every((d) => d.score === 'height'));
const strict = truck();
tracker(challenges.opendiffs, 'gq', store).update(strict);
assert.ok(strict.banned.winch && strict.banned.front, 'Open diffs keeps the winch off');

// Drives.
const R = await sim.init(),
  obstacles = [{ terrain: true, points: g.position, indices: g.index }];
rocks(new T.Scene(), obstacles, g, true);
function drive(id, line, range = '4L') {
  const c = sim.create(R, obstacles, id, r.camp.s, 0),
    v = c.vehicle;
  assert.ok(c.banned.winch);
  for (let i = 0; i < 2 && v.transfer.mode !== range; i++) sim.operate(c, 'range');
  sim.operate(c, 'front');
  sim.operate(c, 'rear');
  for (let i = 0; i < 4 && sim.operate(c, 'tyres') !== '18 psi'; i++);
  sim.operate(c, 'winch');
  assert.ok(!c.winch.attached, 'The winch works on the hill');
  let since = 0,
    best = 0;
  while (c.time - since < (c.s < 5 ? 40 : 5) && c.time < 100) {
    const look = c.s + 4 + 0.35 * c.v,
      i = Math.max(
        1,
        line.findIndex(([, s]) => s > look),
      ),
      [xa, sa] = line[i - 1],
      [xb, sb] = line[i],
      x = xa + (xb - xa) * Math.min(1, Math.max(0, (look - sa) / (sb - sa)));
    const turn = Math.atan2(x - c.x, look - c.s) - c.yaw;
    sim.step(c, {
      drive: 1,
      axis: Math.max(-1, Math.min(1, 2.6 * Math.atan2(Math.sin(turn), Math.cos(turn)))),
    });
    assert.ok([c.x, c.s, c.y].every(Number.isFinite));
    if (c.phase !== 'driving') break;
    if (c.high > best + 0.15) {
      best = c.high;
      since = c.time;
    }
  }
  assert.ok(c.phase !== 'finished', id + ' reached the top');
  const { high = 0 } = c;
  c.physics.free();
  return high;
}
const straight = (x) => [
  [0, -88],
  [0.6 * x, -50],
  [x, -5],
  [x, 400],
];
/** Up through one way in each ledge, always one of the nearest. */
function winding(seed) {
  let x = -20 + 13 * seed;
  const line = [
    [0, -88],
    [x * 0.5, -45],
  ];
  ledges.forEach((l, i) => {
    const ways = l.ways.slice().sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x)),
      w = ways[(seed + i) % 2];
    x = w.x;
    const s = ledgeAt(l, x);
    line.push([x, s - w.run - 1.2], [x, s + 1.5]);
  });
  return [...line, [x, 400]];
}
/** Along the edge of the bare face. */
const edge = (d) => {
  const line = [
    [0, -88],
    [18 * d, -30],
  ];
  for (let s = 0; s < 170; s += 3) {
    let x = d * (half(s) - 9);
    while (beside(x, s) < -1) x += 0.25 * d;
    line.push([x, s]);
  }
  return [...line, [line.at(-1)[0], 400]];
};
const seen = [];
for (const id of (process.env.VEHICLES || 'bigbronco,prado').split(',')) {
  const run = (lines) => lines.map((l) => +drive(id, l).toFixed(1));
  const direct = run([-18, -9, 0, 9, 18].map(straight)),
    wound = run([0, 1, 2, 3].map(winding)),
    sides = run([-1, 1].map(edge));
  seen.push(...direct, ...wound, ...sides);
  console.log(id, 'straight', ...direct, '· winding', ...wound, '· edges', ...sides);
}
assert.ok(Math.max(...seen) < 0.8 * r.top, 'Something got within reach of the top');
console.log(
  'Ground, starting places, height scores, flags and',
  seen.length,
  'drives passed. The top is',
  r.top.toFixed(0),
  'm up',
);
