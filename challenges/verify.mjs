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
const { challenges, splits, tracker, unavailable, requested, formatTime, formatDelta } =
  await import('./challenge.js');

// Rules that need no driving.
assert.equal(formatTime(75.04), '1:15.0');
assert.equal(formatTime(9.96), '0:10.0');
assert.equal(formatTime(59.96), '1:00.0');
assert.equal(formatTime(0), '0:00.0');
assert.equal(formatDelta(-1.24), '−1.2');
assert.equal(requested(new URLSearchParams('challenge=hutrun')), challenges.hutrun);
assert.equal(requested(new URLSearchParams('challenge=nope')), null);
assert.ok(unavailable({ offRidge: true }));
assert.ok(unavailable({ room: 'crew' }));
assert.ok(unavailable({ climb: true }));
assert.equal(unavailable({}), '');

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

const R = await init(),
  { obstacles } = world(new T.Scene());
const id = process.env.RIG || 'shortie';
function drive(t) {
  const c = create(R, obstacles, id, 10);
  for (const key of ['range', 'front', 'rear', 'crawl']) operate(c, key);
  const events = [];
  let best = 0,
    slow = 0;
  for (let i = 0; i < 33000 && ['ready', 'driving'].includes(c.phase); i++) {
    step(c, { drive: 1, axis: steering(c, id, 'main') });
    const e = t.update(c);
    if (e) events.push(e);
    if (c.s > best + 0.22) {
      slow = 0;
      best = c.s;
    } else if (++slow > 240) break;
  }
  c.physics.free();
  return { c, events };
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
console.log('challenge checks passed');
