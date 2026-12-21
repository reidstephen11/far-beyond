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
  ['camel', 4, 'behind'],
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
  const angles = kit.placed.map(({ body }) => new T.Quaternion().copy(body.rotation()).normalize());
  let moved = 0,
    tilt = 0,
    lift = 0,
    contact = 0;
  for (let frame = 0; frame < 240; frame++) {
    step(c, { drive: frame < 40 ? 0 : key === 'behind' ? -1 : 1, hold: frame < 40 });
    if (c.vehicle.wheels.some((w) => w.contact && w.surface === SurfaceId.Board)) contact++;
    kit.placed.forEach(({ body }, i) => {
      const a = initial[i],
        b = body.translation();
      moved = Math.max(moved, Math.hypot(b.x - a.x, b.z - a.z));
      lift = Math.max(lift, Math.abs(b.y - a.y));
      tilt = Math.max(tilt, angles[i].angleTo(new T.Quaternion().copy(body.rotation()).normalize()));
    });
  }
  assert.ok(contact > 0, rig + ' must drive on the boards');
  if (kit.placed[0].kind === 'maxtrax') {
    assert.ok(moved > 0.002 && moved <= 0.121, rig + ' travel ' + moved);
    assert.ok(tilt <= 0.091 && lift < 0.14, rig + ' lifted or flipped a board');
  } else {
    assert.equal(moved, 0);
    assert.equal(lift, 0);
    assert.ok(tilt < 1e-6);
  }
  console.log(rig, key, contact, 'frames on boards, maximum shift', Math.round(moved * 1000), 'mm');
  kit.recall(c.physics);
  assert.equal(kit.carried, 4);
  c.physics.free();
}
