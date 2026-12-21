// Run with vite-node. Drive onto the first broken shelves and stop against
// the rock. The checks are about the boards, not how far the truck gets.
import assert from 'node:assert/strict';
import * as T from 'three';
globalThis.location = { pathname: '/', search: '?track=coffs' };
const { init, create, operate, step } = await import('../crossing/simulation.js');
const { world } = await import('../crossing/world.js');
const { line } = await import('./route.js');
const { groups, Groups } = await import('../src/sim/physics.ts');
const { SurfaceId } = await import('../src/data/surfaces.ts');
const { pack } = await import('../glasshouse/recovery.js');
globalThis.document = {
  createElement: () => ({
    getContext: () =>
      new Proxy({ createImageData: () => ({ data: { set() {} } }) }, { get: (t, k) => t[k] || (() => {}) }),
  }),
};
const R = await init(),
  { obstacles } = world(new T.Scene());
const mask = groups(Groups.DYNAMIC, Groups.TERRAIN | Groups.STATIC);

function gap(c, body, board, end) {
  let gap = Infinity;
  for (const u of [-0.5, 0, 0.5])
    for (const d of [0, 0.09]) {
      const p = new T.Vector3(board.width * u, -board.thickness / 2, end * (board.length / 2 - d))
        .applyQuaternion(body.rotation())
        .add(body.translation());
      const ray = new R.Ray({ x: p.x, y: c.y + 2, z: p.z }, { x: 0, y: -1, z: 0 });
      const hit = c.physics.world.castRay(
        ray,
        12,
        true,
        undefined,
        mask,
        undefined,
        undefined,
        (col) => c.physics.colliderSurface.get(col.handle) !== SurfaceId.Wood,
      );
      assert.ok(hit);
      gap = Math.min(gap, p.y - (c.y + 2 - hit.timeOfImpact));
    }
  return gap;
}

function approach(c, side) {
  for (const key of ['range', 'front', 'rear', 'crawl']) operate(c, key);
  let high = c.s,
    stall = 0;
  for (let frame = 0; frame < 2200; frame++) {
    const angle = Math.atan2(line(c.s + 2.9) + side - c.x, 2.9) - c.yaw;
    step(c, {
      drive: 1,
      axis: T.MathUtils.clamp(2.42 * Math.atan2(Math.sin(angle), Math.cos(angle)), -1, 1),
    });
    if (c.s > high + 0.1) {
      high = c.s;
      stall = 0;
    }
    if (++stall >= 85 || c.s > c.retryAt + 24) break;
  }
  for (let frame = 0; frame < 80; frame++) step(c, { drive: 0, hold: true });
}

function checkHeading(v, kit, direction) {
  assert.equal(kit.placed.length, 4);
  for (const [i, { body }] of kit.placed.entries()) {
    const steer = v.wheels[i].steer;
    const along = new T.Vector3(0, 0, 1).applyQuaternion(body.rotation()).setY(0).normalize();
    const forward = new T.Vector3(Math.sin(steer), 0, -Math.cos(steer))
      .applyQuaternion(v.rotation)
      .setY(0)
      .normalize();
    assert.ok(direction * along.dot(forward) > 0.999, 'Board must follow the steered tyre');
  }
}

for (const [spawn, side, key] of [
  [10, 0, 'boards'],
  [10, 0, 'behind'],
  [10, -0.85, 'boards'],
  [60, -0.85, 'boards'],
  [113, 0, 'boards'],
  [166, -0.85, 'boards'],
  [221, 0, 'boards'],
  [278, 0.85, 'behind'],
]) {
  const c = create(R, obstacles, 'shortie', spawn, side);
  const v = c.vehicle,
    kit = c.tools.planks,
    board = kit.board(v);
  if (side || spawn !== 10) approach(c, side);
  const s = c.s;
  const direction = key === 'behind' ? -1 : 1;
  // Turn both ways on the flat pad before testing a straight pull-away.
  if (spawn === 10 && !side) {
    for (let frame = 0; frame < 25; frame++) step(c, { drive: 0.001, hold: true, axis: direction });
    assert.ok(v.wheels[0].steer * direction > 0.2);
    operate(c, key);
    checkHeading(v, kit, direction);
    assert.equal(kit.pickUp(v, c.physics), 4);
    for (let frame = 0; frame < 35; frame++) step(c, { drive: 0, hold: true });
  }
  operate(c, key);
  checkHeading(v, kit, direction);
  const initial = pack(kit);
  let worst = 0;
  for (const [i, { body }] of kit.placed.entries()) {
    const near = gap(c, body, board, -1);
    worst = Math.max(worst, near);
    assert.ok(near < 0.1, 'Board ' + i + ' floats ' + near + ' m at ' + s);
    assert.ok(Math.min(near, gap(c, body, board, 1)) < 0.05, 'No support at either end');
  }
  let contact = 0;
  for (let frame = 0; frame < 220; frame++) {
    step(c, { drive: frame < 35 ? 0 : direction, hold: frame < 35 });
    if (frame < 35 && spawn === 10 && !side) assert.deepEqual(pack(kit), initial, 'Moved while parked');
    if (v.wheels.some((w) => w.contact && w.surface === SurfaceId.Board)) contact++;
  }
  assert.ok(contact > 0, 'No tyre used any board at ' + s);
  assert.notDeepEqual(pack(kit), initial, 'No movement passed on to the other trucks');
  if (spawn === 10 && !side)
    assert.ok(direction * (c.s - s) > board.length, 'The entry ramps blocked the flat start');
  console.log(
    s.toFixed(1) + ' m',
    key,
    'largest tyre-end gap',
    Math.round(worst * 1000),
    'mm,',
    contact,
    'frames in contact',
  );
  c.physics.free();
}
