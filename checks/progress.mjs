import assert from 'node:assert/strict';
import { savedStop, saveStop, forgetStop } from '../crossing/progress.js';
import { retrySpot } from '../crossing/retry.js';

const box = new Map();
globalThis.localStorage = {
  getItem: (k) => box.get(k) ?? null,
  setItem: (k, v) => box.set(k, v),
  removeItem: (k) => box.delete(k),
};
const old = { track: 'fraser', vehicle: 'shortie', when: Date.now(), at: 95, retries: 2 };
box.set('far-beyond-progress', JSON.stringify(old));
assert.equal(savedStop('fraser', 'shortie').at, 95);
saveStop('fraser', 'ranger', 200);
saveStop('tasmania', 'shortie', 830, 0, 2, true);
saveStop('glasshouse', 'jeep', 292, 2);
saveStop('glasshouse', 'willys', 118, 1);
assert.equal(savedStop('glasshouse', 'willys').at, 118);
saveStop('glasshouse', 'rangie', 292, 2);
forgetStop('glasshouse', 'willys');
assert.equal(savedStop('glasshouse', 'rangie').at, 292);
assert.equal(savedStop('glasshouse', 'willys'), null);
assert.equal(savedStop('fraser', 'shortie').at, 95);
saveStop('fraser', 'shortie', 300);
assert.equal(savedStop('fraser', 'shortie').at, 300);
forgetStop('fraser', 'shortie');
assert.equal(savedStop('fraser', 'shortie'), null);
assert.equal(savedStop('fraser', 'ranger').at, 200);
assert.equal(savedStop('tasmania', 'shortie').shortcut, true);
assert.equal(savedStop('glasshouse', 'jeep').branch, 2);
saveStop('coffs', 'jeep', 120, 0, 1, false, [[2147516416, 0.75]]);
assert.deepEqual(savedStop('coffs', 'jeep').churn, [[2147516416, 0.75]]);
box.set('far-beyond-progress', JSON.stringify({ ...old, when: Date.now() - 8 * 86400000 }));
assert.equal(savedStop('fraser', 'shortie'), null);
globalThis.localStorage = null;
saveStop('wire-ridge', 'ranger', 76);
assert.equal(savedStop('wire-ridge', 'ranger'), null);
for (const stop of [76, 52, 95.13674864638527]) {
  const slots = Array.from({ length: 6 }, (_, seat) =>
    retrySpot(
      stop,
      seat,
      Array.from({ length: 6 }, (_, i) => ({ seat: i, s: 0 })).filter((p) => p.seat !== seat),
      () => true,
    ),
  );
  assert.equal(new Set(slots).size, 6);
  const parked = [{ seat: 2, s: stop }];
  const simultaneous = [0, 1].map((i) => retrySpot(stop, i, [...parked, { seat: 1 - i, s: 0 }], () => true));
  assert.ok(Math.abs(simultaneous[1] - simultaneous[0]) > 6.5);
  for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) assert.ok(Math.abs(slots[i] - slots[j]) > 6.5);
  assert.notEqual(
    retrySpot(stop, 0, [{ s: stop, seat: 1, away: true }], () => true),
    stop,
  );
  assert.equal(
    retrySpot(stop, 1, [{ s: stop, seat: 0 }], () => false),
    undefined,
  );
}
console.log(
  'Legacy saves, separate tracks and trucks, expiry, blocked storage, six simultaneous choices and occupied stops passed.',
);
