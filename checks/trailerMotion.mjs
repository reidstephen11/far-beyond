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
const { boatView } = await import('../src/render/boatTrailer.ts');
const { followBody } = await import('../src/render/followBody.ts');
const { hitchPoint } = await import('../src/data/trailers.ts');
const { obstacles } = world(new T.Scene());
const c = create(await init(), obstacles, 'shortie', 209);
c.towBoat();
for (const key of ['range', 'front', 'rear', 'crawl']) operate(c, key);
const truck = new T.Group(),
  view = boatView(null),
  t = c.trailer;
const ball = hitchPoint(c.vehicle.tuning);
const onBody = (root, local) =>
  new T.Vector3().copy(local).applyQuaternion(root.quaternion).add(root.position);
const jolts = [],
  gaps = [];
let last,
  before,
  maxGap = 0;
for (let i = 0; i < 900; i++) {
  step(c, { drive: 1, axis: steering(c, 'shortie') });
  gaps.push(t.distanceToHitch(c.vehicle));
  maxGap = Math.max(maxGap, gaps.at(-1));
  for (const alpha of [0.25, 0.75, 1]) {
    followBody(truck, c.vehicle, alpha);
    view.update(t, alpha, truck);
    const gap = onBody(truck, ball).distanceTo(onBody(view.root, t.tuning.coupling));
    assert.ok(gap < 1e-6, 'The rendered coupling left the truck');
  }
  // Change in travel per frame at the back of the bait board.
  const rack = onBody(view.root, { x: 0, y: 1.68, z: 0.7 });
  if (before) jolts.push(before.add(rack).addScaledVector(last, -2).length());
  before = last;
  last = rack;
}
c.physics.free();
const p95 = jolts.sort((a, b) => a - b)[Math.floor(0.95 * jolts.length)];
assert.ok(c.s > 224, 'Did not reach the rough stretch');
// A tyre hitting rock can part the loaded boat's hitch for a frame or two. It must shut again.
const p99 = gaps.sort((a, b) => a - b)[Math.floor(0.99 * gaps.length)];
assert.ok(p99 < 0.01, 'Hitch stayed open by ' + p99 + ' m');
// How far depends on how it meets the rock: 14 to 32 mm for starts within half a metre of this one.
assert.ok(maxGap < 0.035, 'Hitch opened by ' + maxGap + ' m');
assert.ok(p95 < 0.006, 'Repeated load jumps of ' + p95 + ' m');
console.log(
  'Big Red, peak hitch gap',
  (maxGap * 1000).toFixed(2),
  'mm, 95th percentile rack jolt',
  (p95 * 1000).toFixed(2),
  'mm',
);
