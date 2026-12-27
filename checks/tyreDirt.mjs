// Stationary rig. Only the rear left wheel spins.
import assert from 'node:assert/strict';
import * as T from 'three';
import { SurfaceId as S } from '../src/data/surfaces.ts';
import { vehicles } from '../src/data/vehicles.ts';
import { ChurnMap } from '../src/sim/world/churn.ts';

globalThis.location = new URL('https://example.org/?track=coffs');
const { spray } = await import('../tasmania/spray.js');
assert.ok((await import('../coffs/route.js')).coffs);
const { trail } = await import('../crossing/trail.js');
const { TyreBlur } = await import('../src/render/tyreMotion.ts');
const { markVehicle } = await import('../crossing/tyreView.js');
{
  // The blur on a spinning tyre draws before every water surface (0 and up), so the water covers it.
  const wheel = new T.CylinderGeometry(0.4, 0.4, 0.25, 24).rotateZ(Math.PI / 2);
  const n = wheel.attributes.position.count;
  wheel.setAttribute('materialSlot', new T.Float32BufferAttribute(new Float32Array(n), 1));
  wheel.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(n * 3), 3));
  const blur = new TyreBlur(wheel, { bead: 0.2 }, 0.4, 0);
  markVehicle(new T.Group().add(blur.mesh));
  blur.set(1, true);
  assert.ok(blur.mesh.visible && blur.mesh.renderOrder < 0);
  // It also hides the water behind it.
  assert.ok(blur.mesh.material.depthWrite);
}
const dt = 1 / 60;
// Every lump and puff leaves the spinning tyre, and heads the way its tread is moving.
function flung(scene, slip) {
  let count = 0;
  for (const name of ['flung dirt', 'dust and spatter']) {
    const { origin, launch } = scene.getObjectByName(name).geometry.attributes;
    for (let i = 0; i < launch.count; i++) {
      if (!launch.getW(i)) continue;
      count++;
      assert.ok([launch.getX(i), launch.getY(i), launch.getW(i), origin.getY(i)].every(Number.isFinite));
      assert.ok(Math.abs(origin.getX(i) - 20) < 1, name + ' from an idle tyre');
      assert.ok(launch.getZ(i) * Math.sign(slip) > 0, name + ' direction');
      assert.ok(launch.getW(i) < 5, name + ' stays in the air');
    }
  }
  return count;
}
function thrown(peat, slip, contact = true, soft = 1, surface, depth = 0) {
  const scene = new T.Scene();
  const effects = peat ? spray(scene) : trail(scene);
  const c = {
    yaw: 0,
    v: 0,
    spin: 1,
    depth: 0,
    time: 0,
    phase: 'driving',
    tyres: Array.from({ length: 4 }, (_, i) => ({ x: i * 10, h: 0, s: 0, soft, contact, depth })),
    vehicle: {
      wheels: Array.from({ length: 4 }, (_, i) => ({
        surface,
        steer: 0,
        spin: i === 2 ? 1 : 0,
        treadSlip: i === 2 ? slip : 0,
      })),
    },
  };
  for (let i = 0; i < 12; i++) effects(c, dt, 0, 0, 1);
  if (!peat) return flung(scene, slip);
  const cloud = scene.children.at(-1);
  const count = cloud.geometry.drawRange.count;
  const pos = new T.Vector3();
  for (let i = 0; i < count; i++) {
    pos.fromBufferAttribute(cloud.geometry.attributes.position, i);
    assert.ok(Math.abs(pos.x - 20) < 1, 'spray from an idle tyre');
    // The peat emitter starts 28 cm ahead of the contact point.
    assert.ok(pos.z * Math.sign(slip) + 0.28 > 0, 'spray direction');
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
  if (peat) assert.equal(count(-8), fast);
  else assert.ok(Math.abs(count(-8) - fast) < 0.2 * fast);
  console.log(peat ? 'peat' : soft ? 'mud' : 'dust', slow, fast);
}
// In water too, only the spinning tyre throws any.
assert.ok(thrown(true, 8, true, 1, S.Mud, 0.2) > 0);
// Nothing flies through the bodywork. Pieces that would are aimed again, or stop where they hit.
for (const id of ['bigbronco', 'willys', 'shortie']) {
  const { tuning } = vehicles[id];
  const scene = new T.Scene();
  const effects = trail(scene);
  const axle = tuning.wheels.map((w) => ({ x: w.x, s: -w.z }));
  const c = {
    yaw: 0,
    v: 0,
    spin: 1,
    depth: 0,
    time: 0,
    phase: 'driving',
    tyres: axle.map((w) => ({ ...w, h: 0, soft: 1, contact: true, depth: 0 })),
    vehicle: {
      tuning,
      position: { x: 0, y: tuning.wheelRadius + 0.3 - tuning.wheels[0].y, z: 0 },
      rotation: { x: 0, y: 0, z: 0, w: 1 },
      wheels: axle.map(() => ({ surface: S.Mud, steer: 0, treadSlip: 8 })),
    },
  };
  for (let i = 0; i < 60; i++) effects(c, dt, 0, 0, 1);
  const { origin, launch, form } = scene.getObjectByName('flung dirt').geometry.attributes;
  let through = 0,
    flown = 0;
  for (let i = 0; i < launch.count; i++) {
    const air = launch.getW(i);
    if (!air) continue;
    flown++;
    // A piece that hits has shrunk to nothing by then, so it may touch the shell but not cross it.
    const end = form.getZ(i) < 0 ? air - 0.09 : air;
    for (let t = 0; t < end; t += 0.01) {
      const x = origin.getX(i) + launch.getX(i) * t,
        y = origin.getY(i) + launch.getY(i) * t - 4.905 * t * t - c.vehicle.position.y,
        z = origin.getZ(i) + launch.getZ(i) * t;
      if (
        tuning.bodyBoxes.some(
          (b) => Math.abs(x - b.cx) < b.hx && Math.abs(y - b.cy) < b.hy && Math.abs(z - b.cz) < b.hz,
        )
      ) {
        through++;
        break;
      }
    }
  }
  console.log(id, through, 'of', flown, 'through the body');
  assert.ok(flown > 300 && through === 0, id + ' has dirt flying through it');
}
// Mud comes up through a flooded bog hole. Clean creek beds and recovery boards give nothing,
// and bare rock only dust.
assert.ok(thrown(false, 8, true, 1, S.Mud, 0.5) > 0);
assert.equal(thrown(false, 8, true, 1, S.Mud, 1.2), 0);
assert.equal(thrown(false, 8, true, 1, S.Water, 0.3), 0);
assert.equal(thrown(false, 8, true, 0, S.Board), 0);
assert.ok(thrown(false, 8, true, 0, S.Rock) < thrown(false, 8, true, 0, S.Dirt) / 4);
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
