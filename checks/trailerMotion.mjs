// Run with node_modules/.bin/vite-node checks/trailerMotion.mjs.
// Crawling from Big Red used to leave the trailer 58 mm behind at 220 m,
// then whip the load forward. Check the joint and the picture independently.
import assert from 'node:assert/strict';
import * as T from 'three';
globalThis.location = { pathname: '/ridge.html', search: '' };
globalThis.document = {
  createElement: () => ({
    getContext: () =>
      new Proxy({ createImageData: () => ({ data: { set() {} } }) }, { get: (t, k) => t[k] || (() => {}) }),
  }),
};
const { init, create, step, operate } = await import('../crossing/simulation.js');
const { world } = await import('../crossing/world.js');
const { steering } = await import('../ridge/line.mjs');
const { quadView } = await import('../src/render/quadTrailer.ts');
const { followBody } = await import('../src/render/followBody.ts');
const { hitchPoint } = await import('../src/data/trailers.ts');
const { obstacles } = world(new T.Scene());
const c = create(await init(), obstacles, 'shortie', 209);
c.towQuad();
for (const key of ['range', 'front', 'rear', 'crawl']) operate(c, key);
const truck = new T.Group(),
  view = quadView(null),
  t = c.trailer;
const ball = hitchPoint(c.vehicle.tuning);
const onBody = (root, local) =>
  new T.Vector3().copy(local).applyQuaternion(root.quaternion).add(root.position);
const jolts = [];
let last,
  before,
  maxGap = 0;
for (let i = 0; i < 900; i++) {
  step(c, { drive: 1, axis: steering(c, 'shortie') });
  maxGap = Math.max(maxGap, t.distanceToHitch(c.vehicle));
  for (const alpha of [0.25, 0.75, 1]) {
    followBody(truck, c.vehicle, alpha);
    view.update(t, alpha, truck);
    const gap = onBody(truck, ball).distanceTo(onBody(view.root, t.tuning.coupling));
    assert.ok(gap < 1e-6, 'The rendered coupling left the truck');
  }
  // Change in travel per frame at the back of the luggage rack.
  const rack = onBody(view.root, { x: 0, y: 1.07, z: 0.76 });
  if (before) jolts.push(before.add(rack).addScaledVector(last, -2).length());
  before = last;
  last = rack;
}
c.physics.free();
const p95 = jolts.sort((a, b) => a - b)[Math.floor(0.95 * jolts.length)];
assert.ok(c.s > 224, 'Did not reach the rough stretch');
assert.ok(maxGap < 0.01, 'Hitch opened by ' + maxGap + ' m');
assert.ok(p95 < 0.006, 'Repeated load jumps of ' + p95 + ' m');
console.log(
  'Big Red, peak hitch gap',
  (maxGap * 1000).toFixed(2),
  'mm, 95th percentile rack jolt',
  (p95 * 1000).toFixed(2),
  'mm',
);
