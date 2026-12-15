import assert from 'node:assert/strict';
import * as T from 'three';
globalThis.location = { pathname: '/', search: '?track=fraser' };
const { testDrive } = await import('../challenges/testDrive.mjs');
const { init, create, operate, step } = await import('../crossing/simulation.js');
const { world } = await import('../crossing/world.js');
const { line, at, metres, waterAt, stages, offset, creeks, end, length, height } = await import('./route.js');
globalThis.document = { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }) };
const { obstacles } = world(new T.Scene());
const R = await init();
for (const h of stages) {
  assert.ok(Math.abs(metres(h.stop) - h.m) < 0.01);
  assert.equal(waterAt(line(h.stop), h.stop), null, h.name);
}
assert.equal(at(length), end);
for (const c of creeks) {
  const x = line(c.s);
  assert.equal(waterAt(x, c.s), c.level);
  assert.ok(height(x, c.s) > c.level - 0.6);
}
const clamp = (v, a = -1, b = 1) => Math.min(b, Math.max(a, v));
for (const id of (process.env.RIG || 'shortie').split(',')) {
  const c = create(R, obstacles, id);
  const score = testDrive(c, id);
  for (const key of ['range', 'tyres', 'tyres']) operate(c, key);
  let deepest = [0, 0],
    last = 0,
    high = 0,
    stagesPassed = new Set();
  while (!c.reason && c.phase !== 'finished' && c.time < 520) {
    const m = metres(c.s),
      ahead = at(m + 4.3);
    const angle = Math.atan2(line(ahead) - c.x, ahead - c.s) - c.yaw;
    const near = creeks.findIndex((k) => Math.abs(c.s - k.s) < 16);
    const target = near >= 0 ? 3.1 : m > 915 && m < 1100 ? 4 : 5.7;
    step(c, {
      axis: clamp(2.77 * Math.atan2(Math.sin(angle), Math.cos(angle))),
      drive: clamp((target - c.v) * 1.36, -0.72),
    });
    score?.step();
    if (near >= 0) deepest[near] = Math.max(deepest[near], c.depth);
    if (m > high + 0.24) {
      high = m;
      last = c.time;
    }
    stagesPassed.add(c.retryAt);
    if (c.time > last + 7) break;
  }
  console.log(
    id,
    c.phase,
    c.reason,
    Math.round(metres(c.s)) + ' m',
    Math.round(c.time) + ' s',
    deepest.map((d) => Math.round(100 * d) + ' cm'),
    offset(c.x, c.s).toFixed(2) + ' m off centre',
  );
  score?.check();
  c.physics.free();
  assert.equal(c.phase, 'finished');
  assert.equal(stagesPassed.size, stages.length);
  assert.ok(deepest[0] > 0.19 && deepest[1] > deepest[0]);
}
