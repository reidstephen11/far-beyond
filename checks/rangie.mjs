// node_modules/.bin/vite-node checks/rangie.mjs
import assert from 'node:assert/strict';
import { Raycaster, Vector3 } from 'three';
import { vehicles } from '../src/data/vehicles.ts';
import { engineSynthTunings } from '../src/data/audio.ts';
import { hitchPoint } from '../src/data/trailers.ts';
import { VehicleModel } from '../src/render/vehicleModel.ts';
import { VehicleMaterial as M } from '../src/render/vehicleGeometry.ts';
import { vehicleLooks } from '../src/render/vehicleLooks.ts';
import { takeMountedSpares } from '../src/render/spares.ts';
import { createTransferState, shiftTransfer } from '../src/sim/vehicle/transferCase.ts';
import { challenges, tracker, loadBest, rations } from '../challenges/challenge.js';

const { tuning: t, cabin } = vehicles.rangie;
assert.equal(t.wheels[2].z - t.wheels[0].z, 2.54);
assert.equal(t.wheels[1].x - t.wheels[0].x, 1.486);
assert.equal(t.wheelRadius, 0.375);
assert.equal(t.engine.fuel.tankLitres, 86);
assert.equal(engineSynthTunings.rangie.firingOrder.length, 8);
assert.equal(engineSynthTunings.rangie.starter.seconds, t.engine.crankSeconds);
assert.deepEqual(t.gearbox.ratios, [3.65, 2.18, 1.44, 1, 0.79]);
assert.equal(t.ranges.low.ratio, 3.32);
const transfer = createTransferState();
for (const mode of ['4L', '4H']) {
  assert.ok(shiftTransfer(t, transfer, 0));
  assert.equal(transfer.mode, mode);
}

const model = new VehicleModel(t, true);
assert.equal(model.root.name, 'range-rover-two-door');
assert.equal(model.suspension.group.children.filter((o) => o.name.startsWith('coil-')).length, 4);
assert.deepEqual(
  takeMountedSpares()
    .map((s) => s.facing)
    .sort(),
  ['right', 'up'],
);
for (const count of [4, 3, 2, 1, 0, 4]) {
  model.setPlanksOnRack(count);
  assert.equal(
    model.stowed.reduce((n, p) => n + p.boards, 0),
    count,
  );
}
for (const g of [model.body.geometry, model.wheels[0].mesh.geometry]) {
  for (const attr of Object.values(g.attributes)) assert.ok(attr.array.every(Number.isFinite));
}

const first = (origin, direction) =>
  new Raycaster(origin, direction.normalize()).intersectObject(model.body)[0];
// The winch tray carries the driving lamps at grille height, inside the two plate uprights.
const lamps = vehicleLooks.rangie.lamps;
assert.equal(lamps.roof.length, 2);
for (const { x, y, z } of lamps.roof) {
  assert.ok(Math.abs(x) > 0.23 && Math.abs(x) < 0.3);
  assert.ok(Math.abs(y - lamps.head[0].y) < 0.03 && z < lamps.head[0].z);
}
// Check the reflectors as well as the bulbs. A bare bulb in an empty ring must fail.
for (const [pair, mat] of [
  [lamps.head, M.Headlamp],
  [lamps.roof, M.DrivingLamp],
]) {
  for (const { x, y } of pair) {
    for (const [dx, dy] of [
      [0.008, 0.008],
      [-0.072, 0],
      [0.072, 0],
      [0, 0.072],
      [0, -0.072],
    ]) {
      const hit = first(new Vector3(x + dx, y + dy, -3), new Vector3(0, 0, 1));
      assert.equal(hit.face.materialIndex, mat);
    }
  }
}
for (const side of [-1, 1]) {
  const indicator = first(new Vector3(side * 0.725, 0.405, -3), new Vector3(0, 0, 1));
  assert.equal(indicator.face.materialIndex, M.Amber);
}
const winch = t.winchMount;
const hook = first(new Vector3(winch.x, winch.y, -3), new Vector3(0, 0, 1));
assert.equal(hook.face.materialIndex, M.Paint);
assert.ok(Math.abs(hook.point.z - winch.z) < 0.025);
// The trailer socket must coincide with the centre of the 50 mm ball.
const hitch = hitchPoint(t);
const ball = first(new Vector3(hitch.x, hitch.y, 3), new Vector3(0, 0, -1));
assert.ok(Math.abs(ball.point.z - hitch.z - 0.025) < 0.001);
assert.ok(cabin.eye.x > 0);
const eye = new Vector3().copy(cabin.eye);
for (const { x } of Object.values(cabin.dials)) {
  const face = first(eye, new Vector3(x, cabin.dialY, cabin.dialZ).sub(eye));
  assert.equal(face.face.materialIndex, M.DialMarks);
}
for (const y of [0.78, 0.82, 0.88, 1.05]) {
  const hit = first(new Vector3(0.4, y, -1), new Vector3(0, 0, 1));
  assert.equal(hit.face.materialIndex, M.Glass, 'dash must stay behind windscreen');
}

// Check the inside shoulder of the tyre against the wheel tub, with the axle
// both level and fully crossed up. No driving inputs or terrain changes.
const bump = t.wheels[0].y - t.suspensionRestLength + t.suspensionTravel;
const droop = bump - 2 * (t.suspensionTravel + t.crawling.extraDroop);
const lock = (t.steering.maxAngleDeg * Math.PI) / 180;
for (const heights of [
  [bump, bump, bump, bump],
  [bump, droop, droop, bump],
  [droop, bump, bump, droop],
]) {
  for (const angle of [-lock, lock]) {
    model.poseWheels(heights, [angle, angle]);
    model.root.updateMatrixWorld(true);
    model.wheels.forEach(({ pivot }, i) => {
      if (heights[i] !== bump) return;
      const inward = -Math.sign(t.wheels[i].x) * 0.08;
      for (const x of [inward, -inward]) {
        const hit = first(
          pivot.localToWorld(new Vector3(x, 0, 0)),
          new Vector3(0, 1, 0).applyQuaternion(pivot.quaternion),
        );
        assert.ok(!hit || hit.distance > t.wheelRadius, 'wheel ' + i + ' at full compression');
      }
    });
  }
}
model.dispose();
const scores = new Map();
const store = { getItem: (k) => scores.get(k), setItem: (k, v) => scores.set(k, v) };
const run = tracker(challenges.hutrun, t.id, store);
assert.ok(run.update({ phase: 'finished', time: 43, retryAt: 0, retries: 0 }).newBest);
assert.equal(loadBest(challenges.hutrun, t.id, store).time, 43);
assert.equal(loadBest(challenges.hutrun, 'perentie', store), null);
assert.ok(rations.rangie > 0);
console.log('Range Rover drivetrain, lights, arches, roof gear, trailer, dash and scores passed.');
