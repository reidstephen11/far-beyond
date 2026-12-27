// Run via vite-node. The old railway bridge at Quandong Station: a tyre must roll over the narrow gaps
// between sleepers and on and off each end without a step. Holes are left open, and how hard they are is
// for Steve to judge, so nothing here drives across them.
import assert from 'node:assert/strict';
import * as T from 'three';
globalThis.location = { pathname: '/', search: '?track=flinders' };
globalThis.document = { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }) };
const { init, create, step } = await import('../crossing/simulation.js');
const { ground } = await import('../crossing/drive.js');
const { ground: mesh } = await import('../flinders/grid.js');
const { ghan } = await import('../flinders/terrain.js');
const { areas } = await import('../flinders/plan.js');
const { railBridge, missing, along, beams, FIRST, LAST } = await import('../flinders/railBridge.js');

const g = mesh(),
  f = ghan.frame,
  obstacles = [{ terrain: true, points: g.position, indices: g.index }];
railBridge({
  scene: new T.Scene(),
  obstacles,
  land: { height: g.height },
  block: new T.BoxGeometry(),
  masonry: new T.MeshBasicMaterial(),
  grain: null,
});
const R = await init();
const start = areas.find((a) => a.id === 'old-ghan').stop;
const c = create(R, obstacles, 'f150', start);
step(c, { drive: 0, hold: true });

const ray = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
/** Height of whatever a tyre would stand on here, from the bridge's own level. */
const deck = (u, v) => {
  const [x, s] = f.at(u, v);
  ray.origin = { x, y: ghan.top + 3, z: -s };
  const hit = c.physics.world.castRay(ray, 12, true, undefined, undefined, undefined, c.vehicle.body);
  return hit ? 3 - hit.timeOfImpact : -Infinity;
};
for (const [v, holes] of [
  [-0.8, missing.left],
  [0.8, missing.right],
]) {
  let before = deck(along(FIRST) - 3, v);
  for (let u = along(FIRST) - 3; u < along(LAST) + 3; u += 0.02) {
    const y = deck(u, v);
    const near = holes.some((i) => Math.abs(u - along(i)) < 0.44 + 0.02);
    if (!near)
      assert.ok(Math.abs(y - before) < 0.06, `a ${(y - before).toFixed(2)} m step at ${u.toFixed(2)}`);
    // Lined up, a tyre in a hole lands on the long beams.
    else assert.ok(y > -0.16 && y < 0.06, `nothing under a tyre in the hole at ${u.toFixed(2)}`);
    before = y;
  }
  // Wide of the beams the hole goes right through.
  const wide = Math.sign(v) * (Math.abs(beams.at[0]) + beams.half + 0.1);
  for (const i of holes) assert.ok(deck(along(i), wide) < -0.4, 'a hole has been filled in');
}

// Rolling on at walking pace, no wheel may lose its footing before the first hole.
const [x, s] = f.at(24, 0),
  h = -f.heading / 2,
  body = c.vehicle.body;
c.phase = 'driving';
body.setTranslation({ x, y: ground(x, s) + 0.8, z: -s }, true);
body.setRotation({ x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) }, true);
for (let i = 0; i < 60 * 12 && f.u(c.x, c.s) < along(5) - 2.2; i++) {
  step(c, {
    drive: Math.min(1, Math.max(-1, (1.7 - c.v) * 0.8 + 0.15)),
    axis: -2 * (c.yaw - f.heading) - 0.5 * f.v(c.x, c.s),
  });
  if (i > 60)
    assert.ok(
      c.vehicle.wheels.every((w) => w.contact),
      `a wheel dropped at ${f.u(c.x, c.s).toFixed(1)}`,
    );
}
assert.ok(f.u(c.x, c.s) > along(5) - 2.3, 'the truck stopped at the first sleepers');
console.log('rail bridge ok');
