// Run via vite-node. Checks Buckley’s Hill: its ground, the starting places, how height is scored, the two
// flags, that nothing on the hill stops a truck dead, and that every run ends short of the top.
// The drives look for bugs and for a way to the top. Steve judges the difficulty.
import assert from 'node:assert/strict';
const memory = new Map();
globalThis.localStorage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) };
globalThis.location = { pathname: '/', search: '?track=buckleys' };
const T = await import('three');
const { country: r, expedition } = await import('../expeditions/route.js');
const { ground: mesh } = await import('../buckleys/grid.js');
const { half, summit } = await import('../buckleys/plan.js');
const { beside, material, rise } = await import('../buckleys/terrain.js');
const { washAt, ways } = await import('../buckleys/wash.js');
const { layout, rocks } = await import('../buckleys/rocks.js');
const { SurfaceId: S } = await import('../src/data/surfaces.ts');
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
for (let s = 5; s < 245; s += 5) assert.ok(rise(s + 5) - rise(s) > rise(s) - rise(s - 5), 'Eases at ' + s);
// It is smooth: no rocks on it, and no step a tyre could hit. Ruts are the sharpest thing there.
assert.ok(
  layout().every((b) => b.s < 0 || b.s > summit - 8 || beside(b.x, b.s) > 1),
  'A rock lies on the hill',
);
let steps = 0;
for (let s = 12; s < 230; s += 0.5)
  for (let x = -20; x <= 20; x += 0.5)
    steps = Math.max(steps, Math.abs(ground(x, s + 0.5) - ground(x, s) - (rise(s + 0.5) - rise(s))));
assert.ok(steps < 0.2, 'A step of ' + steps.toFixed(2) + ' m');
// Washouts get deeper on the way down, and no straight line up the hill misses them all.
const deepest = (from, to) => {
  let deep = 0;
  for (let s = from; s < to; s++)
    for (let x = -24; x <= 24; x += 0.5) deep = Math.max(deep, washAt(x, s).deep);
  return deep;
};
assert.ok(deepest(195, 235) < 0.8 * deepest(50, 90), 'The washouts are as deep at the top');
for (let x = -22; x <= 22; x++) {
  let lost = 0;
  for (let s = 14; s < 185; s++) if (material(x, s) === S.Sand) lost++;
  assert.ok(lost > 14, 'Straight up at ' + x + ' crosses only ' + lost + ' m of loose dirt');
}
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
assert.ok(top > 10);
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
assert.ok(run.best.value < 45);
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
// A best from before the hill was reshaped is left out.
const old = JSON.parse([...memory.values()].find((v) => JSON.parse(v).truck === 'Willys MB'));
const stale = { getItem: () => JSON.stringify({ ...old, hill: undefined }), setItem() {} };
tracker(challenges.hutrun, 'willys', stale).update(truck());
assert.equal(spots.mine, null);
back.update(truck());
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
const across = (line, s) => {
  const i = Math.max(
      1,
      line.findIndex(([, at]) => at > s),
    ),
    [xa, sa] = line[i - 1],
    [xb, sb] = line[i];
  return xa + ((xb - xa) * (s - sa)) / (sb - sa);
};
/** How sharp the tightest bend is in the next 24 m. */
const bend = (line, s) =>
  Math.max(
    ...[6, 12, 18, 24].map(
      (d) => Math.abs(across(line, s + d + 6) - 2 * across(line, s + d) + across(line, s + d - 6)) / 36,
    ),
  );
function drive(id, line, eased = false, range = '4H') {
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
  const speeds = [];
  while (c.time - since < (c.s < 5 ? 40 : 5) && c.time < 100) {
    const look = c.s + 5 + 0.45 * c.v,
      i = Math.max(
        1,
        line.findIndex(([, s]) => s > look),
      ),
      [xa, sa] = line[i - 1],
      [xb, sb] = line[i],
      x = xa + (xb - xa) * Math.min(1, Math.max(0, (look - sa) / (sb - sa)));
    const fast = Math.sqrt(5 / Math.max(0.001, eased && c.s > 0 ? bend(line, c.s) : 0));
    const turn = Math.atan2(x - c.x, look - c.s) - c.yaw;
    // Gentle steering at speed.
    const most = Math.min(1, 0.05 + 40 / Math.max(1, c.v * c.v));
    sim.step(c, {
      // Slow enough for the bend ahead.
      drive: c.v > fast + 1.5 ? -0.35 : c.v > fast ? 0 : 1,
      axis: Math.max(-most, Math.min(most, 2.2 * Math.atan2(Math.sin(turn), Math.cos(turn)))),
    });
    // Nothing on the way up may take the speed out of a truck at once.
    if (c.s > 5 && c.high >= best && beside(c.x, c.s) < -2 && c.vehicle.up().y > 0.7) {
      speeds.push(c.v);
      const lost = speeds.length > 15 ? speeds.shift() - c.v : 0;
      assert.ok(
        lost < 5,
        `${id} lost ${lost.toFixed(1)} m/s at once at ${c.x.toFixed(1)}, ${c.s.toFixed(1)}`,
      );
    } else speeds.length = 0;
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
/** Straight from the foot at `x`, or on a slant to `to` 200 m up. */
const straight = (x, to = x) => [
  [0, -88],
  [0.6 * x, -50],
  [x, -5],
  [x + 2 * (to - x), 395],
];
/** Up the ridges, in the wheel tracks. */
const ridge = ({ path, to }) => [
  [0, -88],
  [path[0] * 0.6, -45],
  ...path.flatMap((x, s) => (s % 4 ? [] : [[x, s]])),
  [path[to], 400],
];
/** Along the edge of the bare face. */
const edge = (d) => {
  const line = [
    [0, -88],
    [18 * d, -30],
  ];
  for (let s = 0; s < 270; s += 3) {
    let x = d * (half(s) - 9);
    while (beside(x, s) < -1) x += 0.25 * d;
    line.push([x, s]);
  }
  return [...line, [line.at(-1)[0], 400]];
};
const seen = [];
for (const id of (process.env.VEHICLES || 'bigbronco,prado').split(',')) {
  const run = (lines, eased) => lines.map((l) => +drive(id, l, eased).toFixed(1));
  const direct = run([
      ...[-20, -15, -10, -5, 0, 5, 10, 15, 20].map((x) => straight(x)),
      straight(-12, -14),
      straight(12, 14),
      straight(0, -14),
      straight(0, 14),
    ]),
    wound = run(ways.map(ridge), true),
    sides = run([-1, 1].map(edge));
  seen.push(...direct, ...wound, ...sides);
  // The line has to matter more than anything else.
  if (id === 'bigbronco')
    assert.ok(Math.min(...wound) > Math.max(...direct), id + ' does as well driving straight');
  console.log(id, 'straight', ...direct, '· ridges', ...wound, '· edges', ...sides);
}
assert.ok(Math.max(...seen) < 0.8 * r.top, 'Something got within reach of the top');
console.log(
  'Ground, starting places, height scores, flags and',
  seen.length,
  'drives passed. The top is',
  r.top.toFixed(0),
  'm up',
);
