// Challenge checks: the test driver from ridge/verify.mjs drives the Hut run while the
// challenge follows it, exactly as the game does. Run with `npm run test:challenges`
// (RIG=perentie and the other trucks as for `npm test`).
import * as T from 'three';
import assert from 'node:assert/strict';
globalThis.location = { pathname: '/ridge.html', search: '' };
globalThis.document = {
  createElement: () => ({
    getContext: () =>
      new Proxy({ createImageData: () => ({ data: { set() {} } }) }, { get: (t, k) => t[k] || (() => {}) }),
  }),
};
const { init, create, operate, step } = await import('../crossing/simulation.js');
const { world } = await import('../crossing/world.js');
const { steering } = await import('../ridge/line.mjs');
const { challenges, splits, tracker, unavailable, requested, formatTime, formatDelta, beats, rations } =
  await import('./challenge.js');

// Rules that need no driving.
assert.equal(formatTime(75.04), '1:15.0');
assert.equal(formatTime(9.96), '0:10.0');
assert.equal(formatTime(59.96), '1:00.0');
assert.equal(formatTime(0), '0:00.0');
assert.equal(formatDelta(-1.24), '−1.2');
assert.equal(requested(new URLSearchParams('challenge=hutrun')), challenges.hutrun);
assert.equal(requested(new URLSearchParams('challenge=nope')), null);
assert.equal(requested(new URLSearchParams('challenge=constructor')), null);
assert.ok(unavailable({ room: 'crew' }));
assert.ok(unavailable({ climb: true }));
assert.equal(unavailable({}), '');
assert.equal(requested(new URLSearchParams('challenge=clean')), challenges.clean);
assert.equal(requested(new URLSearchParams('challenge=fumes')), challenges.fumes);
// Fewer hits win, more fuel left wins; equal at the shown precision, time decides.
assert.ok(beats(challenges.clean, { value: 1, time: 400 }, { value: 2, time: 300 }));
assert.ok(beats(challenges.clean, { value: 2, time: 299 }, { value: 2, time: 300 }));
assert.ok(beats(challenges.fumes, { value: 0.5, time: 400 }, { value: 0.4, time: 300 }));
assert.ok(beats(challenges.fumes, { value: 0.401, time: 299 }, { value: 0.399, time: 300 }));
assert.ok(!beats(challenges.hutrun, { value: 300, time: 300 }, { value: 299, time: 299 }));

const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m };
};
{
  // A retry from a stop is not counted; a retry that lands back at the river is a new run.
  const t = tracker(challenges.hutrun, 'shortie', memory());
  const retried = { retries: 1, retryAt: 209, s: 209, time: 0, phase: 'ready', jack: {} };
  t.update(retried);
  assert.equal(t.hud(retried).note, 'not counted');
  const river = { retries: 1, retryAt: 10, s: 10, time: 0, phase: 'ready', jack: {} };
  t.update(river);
  assert.equal(t.hud(river).note, 'no best yet');
  river.jack.state = 'righting';
  river.phase = 'driving';
  t.update(river);
  assert.equal(t.hud(river).note, 'not counted');
  assert.match(t.summary(river, 'FJ40'), /righted a rollover/);
}
{
  // Clean sheet: each knock counts once, a scrape on the same part within half a second is one
  // hit, and the overheat warning alone is not a hit.
  const t = tracker(challenges.clean, 'shortie', memory());
  const c = {
    retries: 0,
    retryAt: 10,
    s: 10,
    time: 0,
    phase: 'driving',
    jack: {},
    vehicle: { condition: { engine: 1, fuel: 70 } },
    hits: [],
  };
  const at = (time, hits) => {
    Object.assign(c, { time, hits });
    t.update(c);
  };
  at(1, [{ part: 'engine', wheel: -1, health: 0.9, cause: 'knock' }]);
  c.vehicle.condition.engine = 0.9;
  at(1.2, [{ part: 'engine', wheel: -1, health: 0.85, cause: 'knock' }]);
  at(1.3, [{ part: 'tyre', wheel: 2, health: 1, cause: 'rock', fault: 'puncture' }]);
  at(3, [{ part: 'engine', wheel: -1, health: 0.9, cause: 'overheat' }]);
  at(4, [{ part: 'engine', wheel: -1, health: 0.8, cause: 'knock' }]);
  assert.equal(t.hud(c).note, '3 hits');
  assert.match(t.summary(c, 'FJ40'), /^Clean sheet 3 hits · 0:04.0 so far/);
}
{
  // On fumes: a new run starts on the ration and ends when it runs dry.
  const t = tracker(challenges.fumes, 'rodeo', memory());
  const c = {
    retries: 0,
    retryAt: 10,
    s: 10,
    time: 0,
    phase: 'ready',
    jack: {},
    vehicle: { condition: { engine: 1, fuel: 70 } },
  };
  t.update(c);
  assert.equal(c.vehicle.condition.fuel, rations.rodeo);
  assert.ok(c.idleFree);
  assert.equal(t.hud(c).note, rations.rodeo.toFixed(2) + ' L left');
  c.vehicle.condition.fuel = 0;
  c.phase = 'driving';
  t.update(c);
  assert.equal(t.hud(c).note, 'not counted');
  assert.match(t.summary(c, 'Rodeo'), /ran out of fuel/);
}

const R = await init(),
  { obstacles } = world(new T.Scene());
const id = process.env.RIG || 'shortie';
/**
 * One test drive from the river. With `winch`, the driver also does what a player stuck on a
 * restriction or breakdown run would: stuck for about 1.6 s, it winches to whatever the game
 * picks ahead (the E key), and lets go 2.8 m on, when the cable is all but wound in, or before
 * the pull tips the truck past TILT degrees.
 */
const TILT = 45;
function drive(t, { winch = false } = {}) {
  const c = create(R, obstacles, id, 10);
  // The game shows the run panel before the driver can touch a control, so the challenge
  // sets up first. The test driver then asks for low range, both lockers and crawl.
  t.hud(c);
  const refused = [];
  for (const key of ['range', 'front', 'rear', 'crawl']) {
    const said = operate(c, key);
    if (c.banned?.[key]) refused.push(said);
  }
  const events = [];
  let best = 0,
    slow = 0,
    pull = 0,
    pulls = 0;
  for (let i = 0; i < 40000 && ['ready', 'driving'].includes(c.phase); i++) {
    if (winch && c.s > 14 && slow > 94 && !c.winch.attached && pulls < 30) {
      operate(c, 'winch');
      if (!c.winch.attached) break;
      pull = c.s;
      pulls++;
      slow = 0;
    }
    if (c.winch.attached && (c.s - pull > 2.8 || c.winch.length < 2.2 || c.vehicle.tiltDeg() > TILT))
      operate(c, 'winch');
    step(c, { drive: 1, axis: steering(c, id, 'main'), winchIn: c.winch.attached });
    const e = t.update(c);
    if (e) events.push(e);
    if (c.s > best + 0.22) {
      slow = 0;
      best = c.s;
    } else if (++slow > (winch ? 900 : 240)) break;
  }
  c.physics.free();
  return { c, events, refused, pulls };
}

const store = memory();
const first = tracker(challenges.hutrun, id, store);
const one = drive(first);
assert.equal(one.c.phase, 'finished', 'The test driver did not reach the hut');
const named = one.events.filter((e) => e.kind === 'split');
assert.deepEqual(
  named.map((e) => e.name),
  splits.slice(0, -1).map(([, name]) => name),
);
assert.ok(named.every((e, i) => e.delta === null && (i === 0 || e.time >= named[i - 1].time)));
const end = one.events.at(-1);
assert.equal(end.kind, 'finish');
assert.equal(end.time, one.c.time);
assert.ok(end.newBest && !end.previous);
assert.equal(first.best.splits.length, splits.length);
assert.equal(first.best.splits.at(-1), one.c.time);
assert.match(first.summary(one.c, 'FJ40'), /First best/);
console.log(
  id,
  'Hut run',
  formatTime(one.c.time),
  named.map((e) => e.name + ' ' + formatTime(e.time)).join(' · '),
);

// The same drive again, with the best read back from the store: compared, not replaced.
const second = tracker(challenges.hutrun, id, store);
assert.equal(second.best.time, one.c.time);
const two = drive(second);
const again = two.events.at(-1);
assert.equal(again.kind, 'finish');
assert.ok(two.events.filter((e) => e.kind === 'split').every((e) => typeof e.delta === 'number'));
assert.equal(again.newBest, two.c.time < one.c.time);
console.log(id, 'second run', formatTime(two.c.time), second.summary(two.c, 'FJ40'));

// Clean sheet and On fumes, each proved with the test driver.
const clean = tracker(challenges.clean, id, memory());
const three = drive(clean);
assert.equal(three.c.phase, 'finished', 'Clean sheet: the test driver did not reach the hut');
const kept = three.events.at(-1);
assert.equal(kept.kind, 'finish');
assert.ok(Number.isInteger(kept.value) && kept.value >= 0 && kept.newBest);
assert.equal(clean.best.marks.length, splits.length);
console.log(
  id,
  clean.summary(three.c, id),
  three.events
    .filter((e) => e.kind === 'split')
    .map((e) => e.value)
    .join(','),
);

const fumes = tracker(challenges.fumes, id, memory());
const four = drive(fumes);
assert.equal(four.c.phase, 'finished', 'On fumes: the test driver did not reach the hut');
const left = four.events.at(-1);
assert.equal(left.kind, 'finish');
// The ration must leave the test driver plenty: a person drives less tidily.
assert.ok(
  left.value >= 0.6 * rations[id],
  `On fumes: only ${left.value.toFixed(2)} L of ${rations[id]} L left`,
);
console.log(id, fumes.summary(four.c, id), 'ration', rations[id], 'L');
// Restriction and breakdown runs: the banned control refuses or the fault is in place, and the
// test driver still reaches the hut.
{
  // Breakdowns that end a run: on the rim, a boiled engine or a flat battery.
  for (const [name, set, reason] of [
    ['leak', (c) => (c.vehicle.condition.tyres[1] = 0), /on the rim/],
    ['fan', (c) => (c.vehicle.condition.engineHeat = 1.01), /boiled the engine/],
    ['alternator', (c) => (c.battery = 0), /flat battery/],
  ]) {
    const t = tracker(challenges[name], 'shortie', memory());
    const c = {
      retries: 0,
      retryAt: 10,
      s: 10,
      time: 0,
      phase: 'driving',
      jack: {},
      vehicle: { condition: { engine: 1, fuel: 70, tyres: [1, 1, 1, 1], engineHeat: 0.5 } },
    };
    t.update(c);
    assert.equal(t.hud(c).note, { leak: 'tyre 100%', fan: 'temp normal', alternator: 'battery 100%' }[name]);
    set(c);
    t.update(c);
    assert.equal(t.hud(c).note, 'not counted');
    assert.match(t.summary(c, 'FJ40'), reason);
  }
}
const bare = {};
challenges.barehands.prepare(bare);
assert.equal(operate(bare, 'winch'), 'Bare hands: no winch');
assert.equal(
  unavailable({ def: challenges.highrange, vehicle: 'perentie' }),
  'High range only is for the FJ40, PPM Triton, Rodeo, Wildtrak, GQ Patrol, Wrangler TJ or Sooty',
);
assert.equal(unavailable({ def: challenges.highrange, vehicle: 'ranger' }), '');
for (const [name, check] of [
  ['opendiffs', (c) => !c.vehicle.differentials.front && !c.vehicle.differentials.rear],
  ['barehands', (c) => !c.winch.attached],
  ['highrange', (c) => c.vehicle.transfer.mode !== '4L'],
  ['cv', (c) => c.vehicle.brokenDrive[0] && !c.vehicle.brokenDrive.slice(1).some(Boolean)],
  ['leak', (c) => c.leak.wheel === 1 && c.leak.seconds === 660 && c.vehicle.condition.tyres[1] < 0.6],
  ['fan', (c) => c.vehicle.condition.heatGain >= 3 && c.vehicle.condition.engineHeat > 0.85],
  ['alternator', (c) => c.battery > 0 && Math.abs(c.battery - (1 - c.time / 420)) < 1e-8],
]) {
  if (unavailable({ def: challenges[name], vehicle: id })) continue;
  const def = challenges[name];
  const t = tracker(def, id, memory());
  // Runs whose proof needs the winch say so (testWinch); the driver only winches when stuck.
  const run = drive(t, { winch: !!def.testWinch });
  assert.equal(run.c.phase, 'finished', `${def.name}: the test driver did not reach the hut`);
  assert.ok(check(run.c), `${def.name}: the rule was not in force`);
  assert.ok(run.refused.every((m) => m.startsWith(def.name + ':')));
  assert.equal(run.events.at(-1).kind, 'finish');
  console.log(
    id,
    t.summary(run.c, id),
    run.pulls ? `· ${run.pulls} winch pull${run.pulls === 1 ? '' : 's'}` : '',
    run.refused.length ? '· refused: ' + run.refused[0] : '',
  );
}
// The wagon needs space for the trailer to turn past the ledge in Split Gully.
if (id === 'sooty80') {
  const quad = tracker(challenges.quad, id, memory());
  const run = drive(quad, { winch: true });
  assert.equal(run.c.phase, 'finished', 'Quad Run: Sooty did not reach the hut');
  assert.ok(run.c.trailer && !run.c.trailer.tipped);
  assert.equal(run.events.at(-1).kind, 'finish');
  console.log(id, 'Quad Run', formatTime(run.c.time), 'pulls', run.pulls);
}
// Dead alternator: winching runs the battery down, and a flat battery stops the winch.
{
  let c = null,
    start;
  for (start = 20; start < 420 && !c; start += 12) {
    const run = create(R, obstacles, id, start);
    tracker(challenges.alternator, id, memory()).hud(run);
    operate(run, 'winch');
    if (run.winch.attached) c = run;
    else run.physics.free();
  }
  assert.ok(c, 'Dead alternator: no anchor to test the winch on');
  for (let i = 0; i < 60; i++) step(c, { drive: 0, axis: 0 });
  assert.equal(c.battery, 1, 'Waiting to start should not consume charge');
  for (let i = 0; i < 180; i++) step(c, { drive: 0, axis: 0, winchIn: true });
  const used = 1 - c.battery;
  assert.ok(used > 0.02 && used < 0.08, `Dead alternator: 3 s of winching used ${used}`);
  c.battery = 0;
  const length = c.winch.length;
  for (let i = 0; i < 60; i++) step(c, { drive: 0, axis: 0, winchIn: true });
  assert.equal(c.winch.length, length, 'Dead alternator: the winch still pulled on a flat battery');
  console.log(id, `Dead alternator: 3 s of winching used ${(used * 100).toFixed(1)}% of the battery`);
  c.physics.free();
}
console.log('challenge checks passed');
