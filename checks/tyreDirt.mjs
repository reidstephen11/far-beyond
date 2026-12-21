// Stationary rig. Only the rear left wheel spins.
import assert from 'node:assert/strict';
import * as T from 'three';
import { SurfaceId as S } from '../src/data/surfaces.ts';
import { ChurnMap } from '../src/sim/world/churn.ts';

globalThis.location = new URL('https://example.org/?track=coffs');
const { spray } = await import('../tasmania/spray.js');
assert.ok((await import('../coffs/route.js')).coffs);
const { trail } = await import('../crossing/trail.js');
const dt = 1 / 60;
function thrown(peat, slip, contact = true, soft = 1) {
  const scene = new T.Scene();
  const effects = peat ? spray(scene) : trail(scene);
  const c = {
    yaw: 0,
    v: 0,
    spin: 1,
    depth: 0,
    time: 0,
    phase: 'driving',
    tyres: Array.from({ length: 4 }, (_, i) => ({ x: i * 10, h: 0, s: 0, soft, contact, depth: 0 })),
    vehicle: { wheels: Array.from({ length: 4 }, (_, i) => ({ steer: 0, treadSlip: i === 2 ? slip : 0 })) },
  };
  for (let i = 0; i < 12; i++) effects(c, dt, 0, 0, 1);
  const cloud = scene.children.at(-1);
  const count = peat ? cloud.geometry.drawRange.count : cloud.count;
  const pos = new T.Vector3();
  for (let i = 0; i < count; i++) {
    if (peat) pos.fromBufferAttribute(cloud.geometry.attributes.position, i);
    else pos.setFromMatrixPosition(new T.Matrix4().fromArray(cloud.instanceMatrix.array, i * 16));
    assert.ok(Math.abs(pos.x - 20) < 1, 'spray from an idle tyre');
    // The peat emitter starts 28 cm ahead of the contact point.
    assert.ok(pos.z * Math.sign(slip) + (peat ? 0.28 : 0) > 0, 'spray direction');
  }
  return count;
}
for (const [peat, soft] of [
  [false, 1],
  [false, 0],
  [true, 1],
]) {
  const count = (slip, contact) => thrown(peat, slip, contact, soft);
  assert.equal(count(0), 0);
  assert.equal(count(8, false), 0);
  const fast = count(8),
    slow = count(2);
  assert.ok(fast > slow && fast > 0);
  assert.equal(count(-8), fast);
  console.log(peat ? 'peat' : soft ? 'mud' : 'dust', slow, fast);
}
for (const [surface, remaining] of [
  [S.Clay, 0.7],
  [S.Mud, 0.7],
  [S.BlackSoil, 0.7],
  [S.Grass, 0.6],
  [S.Dirt, 0.8],
  [S.Rock, 1],
  [S.Board, 1],
]) {
  const map = new ChurnMap();
  for (let i = 0; i < 1200; i++) map.work(1, 1, surface, 1, 0, 1, dt);
  assert.equal(map.grip(1, 1, surface), remaining);
  assert.equal(map.grip(3, 1, surface), 1);
  assert.equal(new ChurnMap().grip(1, 1, surface), 1);
  // A checkpoint save brings the same grip back after a reload.
  const restored = new ChurnMap();
  restored.restore(JSON.parse(JSON.stringify(map.snapshot())));
  assert.equal(restored.grip(1, 1, surface), remaining);
  restored.restore([[-1, 1], [5, 2], 'x', [7.5, 0.5]]);
  assert.equal(restored.snapshot().length, map.snapshot().length);
}
