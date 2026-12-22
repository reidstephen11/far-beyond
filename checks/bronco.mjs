// node_modules/.bin/vite-node checks/bronco.mjs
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

const { tuning: t, cabin } = vehicles.bronco;
assert.equal(t.wheels[2].z - t.wheels[0].z, 2.337);
assert.ok(Math.abs(t.wheelRadius * 2 - 31 * 0.0254) < 1e-9);
assert.equal(t.engine.fuel.tankLitres, 79);
assert.equal(engineSynthTunings.bronco.starter.seconds, t.engine.crankSeconds);
assert.deepEqual(engineSynthTunings.bronco.firingOrder, [1, 5, 4, 2, 6, 3, 7, 8]);
assert.deepEqual(t.gearbox.ratios, [3.41, 1.86, 1]);
assert.equal(t.ranges.low.ratio, 2.46);
// Part-time four-wheel drive: 2H, 4H and 4L.
const transfer = createTransferState();
const modes = new Set([transfer.mode]);
for (let i = 0; i < 4; i++) {
  shiftTransfer(t, transfer, 0);
  modes.add(transfer.mode);
}
assert.deepEqual([...modes].sort(), ['2H', '4H', '4L']);

const model = new VehicleModel(t, true);
assert.equal(model.root.name, 'ford-bronco-1972');
// Coils in front, leaves behind.
const parts = model.suspension.group.children.map((o) => o.name);
assert.deepEqual(
  parts.filter((name) => name.startsWith('coil-')),
  ['coil-0', 'coil-1'],
);
assert.ok(parts.includes('rear-leaf-springs') && !parts.includes('front-leaf-springs'));
assert.deepEqual(
  takeMountedSpares().map((s) => s.facing),
  ['back'],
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
const ahead = (x, y) => first(new Vector3(x, y, -3), new Vector3(0, 0, 1));
const { head, roof } = vehicleLooks.bronco.lamps;
assert.equal(roof, undefined);
for (const { x, y } of head)
  for (const [dx, dy] of [
    [0.01, 0.012],
    [-0.07, 0],
    [0.07, 0],
    [0, 0.07],
    [0, -0.07],
  ])
    assert.equal(ahead(x + dx, y + dy).face.materialIndex, M.Headlamp);
for (const side of [-1, 1]) {
  assert.equal(ahead(side * 0.408, 0.499).face.materialIndex, M.Amber);
  const lamp = first(new Vector3(side * 0.745, 0.52, 3), new Vector3(0, 0, -1));
  assert.equal(lamp.face.materialIndex, M.Red);
  // Fuel fillers on the left only.
  const filler = first(new Vector3(side * 2, 0.52, 0.905), new Vector3(-side, 0, 0));
  assert.equal(filler.face.materialIndex, side < 0 ? M.Metal : M.Paint);
}
const winch = t.winchMount;
const hook = ahead(winch.x, winch.y);
assert.equal(hook.face.materialIndex, M.Paint);
assert.ok(Math.abs(hook.point.z - winch.z) < 0.025);
// The trailer socket must coincide with the centre of the 50 mm ball.
const hitch = hitchPoint(t);
const ball = first(new Vector3(hitch.x, hitch.y, 3), new Vector3(0, 0, -1));
assert.ok(Math.abs(ball.point.z - hitch.z - 0.025) < 0.001);
assert.ok(cabin.eye.x < 0, 'left-hand drive');
const eye = new Vector3().copy(cabin.eye);
for (const { x } of Object.values(cabin.dials)) {
  const face = first(eye, new Vector3(x, cabin.dialY, cabin.dialZ).sub(eye));
  assert.equal(face.face.materialIndex, M.DialMarks);
}
for (const x of [-0.6, -0.39, 0, 0.5])
  for (const y of [0.87, 0.95, 1.1, 1.18]) {
    const hit = first(new Vector3(x, y, -1), new Vector3(0, 0, 1));
    assert.equal(hit.face.materialIndex, M.Glass, 'nothing in front of the windscreen');
  }

// Check both shoulders of each tyre against the guards, with the axles level and fully crossed up.
const bump = t.wheels[0].y - t.suspensionRestLength + t.suspensionTravel;
const droop = bump - 2 * (t.suspensionTravel + t.crawling.extraDroop);
const lock = (t.steering.maxAngleDeg * Math.PI) / 180;
for (const heights of [
  [bump, bump, bump, bump],
  [bump, droop, droop, bump],
  [droop, bump, bump, droop],
])
  for (const angle of [-lock, 0, lock]) {
    model.poseWheels(heights, [angle, angle]);
    model.root.updateMatrixWorld(true);
    model.wheels.forEach(({ pivot }, i) => {
      if (heights[i] !== bump) return;
      const out = Math.sign(t.wheels[i].x);
      for (const x of [-0.115, 0, 0.115, 0.13])
        for (const turn of [-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2]) {
          const from = pivot.localToWorld(new Vector3(out * x, 0, 0));
          const way = new Vector3(0, Math.cos(turn), Math.sin(turn)).applyQuaternion(pivot.quaternion);
          const hit = first(from, way);
          assert.ok(
            !hit || hit.distance > t.wheelRadius,
            `wheel ${i} at full compression, ${x} across, ${turn} round, lock ${angle.toFixed(2)}: ${hit?.distance}`,
          );
        }
    });
  }
model.dispose();
const scores = new Map();
const store = { getItem: (k) => scores.get(k), setItem: (k, v) => scores.set(k, v) };
const run = tracker(challenges.hutrun, t.id, store);
assert.ok(run.update({ phase: 'finished', time: 43, retryAt: 0, retries: 0 }).newBest);
assert.equal(loadBest(challenges.hutrun, t.id, store).time, 43);
assert.equal(loadBest(challenges.hutrun, 'rangie', store), null);
assert.ok(rations.bronco > 0);
console.log('Bronco drivetrain, springs, lights, tyre clearance, winch, hitch, dash and scores passed.');
