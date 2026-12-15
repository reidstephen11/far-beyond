import * as T from 'three';
import assert from 'node:assert/strict';
globalThis.location = { pathname: '/', search: '?track=glasshouse' };
const { init, create, operate, step } = await import('../crossing/simulation.js');
const { world } = await import('../crossing/world.js');

globalThis.document = {
  createElement: () => ({
    getContext: () =>
      new Proxy({ createImageData: () => ({ data: { set() {} } }) }, { get: (t, k) => t[k] || (() => {}) }),
  }),
};
const R = await init(),
  { obstacles } = world(new T.Scene());
const { SurfaceId } = await import('../src/data/surfaces.ts');
for (const [rig, s, key] of [
  ['shortie', 4, 'boards'],
  ['perentie', 39, 'boards'],
  ['ranger', 72, 'behind'],
  ['triton', 115, 'boards'],
  ['rodeo', 12, 'boards'],
]) {
  const c = create(R, obstacles, rig, s);
  const kit = c.tools.planks;
  operate(c, key);
  assert.equal(kit.placed.length, 4);
  const handles = kit.placed.map(({ body }) => body.collider(0).handle);
  assert.equal(kit.pickUp(c.vehicle, c.physics), 4);
  assert.ok(handles.every((h) => !c.physics.colliderSurface.has(h)));
  operate(c, key);
  assert.equal(kit.placed.length, 4);
  const initial = kit.placed.map(({ body }) => body.translation());
  let moved = 0,
    lift = 0,
    contact = 0;
  for (let frame = 0; frame < 240; frame++) {
    step(c, { drive: frame < 40 ? 0 : key === 'behind' ? -1 : 1, hold: frame < 40 });
    if (c.vehicle.wheels.some((w) => w.surface === SurfaceId.Board)) contact++;
    kit.placed.forEach(({ body }, i) => {
      const a = initial[i],
        b = body.translation();
      moved = Math.max(moved, Math.hypot(b.x - a.x, b.z - a.z));
      lift = Math.max(lift, b.y - a.y);
    });
  }
  assert.ok(contact > 0, rig + ' must drive on the boards');
  assert.equal(moved, 0);
  assert.equal(lift, 0);
  console.log(rig, key, contact, 'frames on planted boards');
  kit.recall(c.physics);
  assert.equal(kit.carried, 4);
  c.physics.free();
}
