// node_modules/.bin/vite-node checks/prado.mjs
import assert from 'node:assert/strict';
import { DoubleSide, Raycaster, Vector3 } from 'three';
import { vehicles } from '../src/data/vehicles.ts';
import { engineSynthTunings } from '../src/data/audio.ts';
import { hitchPoint } from '../src/data/trailers.ts';
import { VehicleModel } from '../src/render/vehicleModel.ts';
import { VehicleMaterial as M } from '../src/render/vehicleGeometry.ts';
import { vehicleLooks } from '../src/render/vehicleLooks.ts';
import { PRADO_DRIVING_LAMPS } from '../src/render/pradoGear.ts';
import { takeMountedSpares } from '../src/render/spares.ts';
import { createTransferState, shiftTransfer } from '../src/sim/vehicle/transferCase.ts';
import { challenges, tracker, loadBest, rations } from '../challenges/challenge.js';

const { tuning: t, cabin } = vehicles.prado;
// Toyota's 2,790 mm wheelbase, on 265/70R17 tyres.
assert.ok(Math.abs(t.wheels[2].z - t.wheels[0].z - 2.79) < 0.001);
assert.ok(Math.abs(t.wheelRadius * 2 - (17 * 0.0254 + 2 * 0.7 * 0.265)) < 1e-9);
assert.equal(t.engine.fuel.tankLitres, 180);
assert.equal(engineSynthTunings.prado.starter.seconds, t.engine.crankSeconds);
assert.deepEqual(engineSynthTunings.prado.firingOrder, [1, 3, 4, 2]);
assert.deepEqual(t.gearbox.ratios, [3.52, 2.042, 1.4, 1, 0.716]);
// All four wheels are always driven: high and low range only.
const transfer = createTransferState();
const modes = new Set([transfer.mode]);
for (let i = 0; i < 4; i++) {
  shiftTransfer(t, transfer, 0);
  modes.add(transfer.mode);
}
assert.ok(!modes.has('2H') && modes.has('4L'));

const model = new VehicleModel(t, true);
// Coils all round, with wishbones and a fixed differential in front.
const parts = model.suspension.group.children.map((o) => o.name);
assert.equal(parts.filter((name) => name.startsWith('coil-')).length, 4);
assert.ok(!parts.includes('rear-leaf-springs'));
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
const { head } = vehicleLooks.prado.lamps;
for (const { x, y } of head) assert.equal(ahead(x + 0.01, y + 0.012).face.materialIndex, M.Headlamp);
for (const { x, y } of PRADO_DRIVING_LAMPS)
  for (const turn of [0, 1, 2, 3, 4, 5]) {
    const hit = ahead(x + 0.1025 * Math.cos(turn), y + 0.1025 * Math.sin(turn));
    assert.equal(hit.face.materialIndex, M.DrivingLamp, 'a ring of light round each cover');
  }
for (const side of [-1, 1]) {
  const lamp = first(new Vector3(side * 0.78, 0.92, 3), new Vector3(0, 0, -1));
  assert.equal(lamp.face.materialIndex, M.Red);
  // The fuel door is on the left only: look for its shut line.
  const door = first(new Vector3(side * 2, 0.6, 1.82), new Vector3(-side, 0, 0));
  assert.equal(door.face.materialIndex, side < 0 ? M.Rubber : M.Paint);
}
const winch = t.winchMount;
const hook = ahead(winch.x, winch.y);
assert.equal(hook.face.materialIndex, M.Paint);
assert.ok(Math.abs(hook.point.z - winch.z) < 0.025);
// The trailer socket must coincide with the centre of the 50 mm ball.
const hitch = hitchPoint(t);
const ball = first(new Vector3(hitch.x, hitch.y, 3), new Vector3(0, 0, -1));
assert.ok(Math.abs(ball.point.z - hitch.z - 0.025) < 0.001);
assert.ok(cabin.eye.x > 0, 'right-hand drive');
const eye = new Vector3().copy(cabin.eye);
for (const { x } of Object.values(cabin.dials)) {
  const face = first(eye, new Vector3(x, cabin.dialY, cabin.dialZ).sub(eye));
  assert.equal(face.face.materialIndex, M.DialMarks);
}
for (const x of [-0.5, -0.2, 0.05, 0.38])
  for (const y of [0.98, 1.05, 1.12, 1.2]) {
    const hit = first(new Vector3(x, y, -1.5), new Vector3(0, 0, 1));
    assert.equal(hit.face.materialIndex, M.Glass, 'nothing in front of the windscreen');
  }

// Panels are drawn from one side only, so none may show its back: not from the driver's seat, nor from outside.
const materials = [model.body.material].flat();
const oneSided = materials.map((m) => m.side !== DoubleSide);
const drawn = materials.map((m) => m.side);
materials.forEach((m) => (m.side = DoubleSide));
const showsBack = (origin, direction) => {
  const hit = first(origin, direction);
  return !!hit && oneSided[hit.face.materialIndex] && hit.face.normal.dot(direction) > 0;
};
let looks = 0,
  backs = 0;
for (let turn = 0; turn < 360; turn += 6)
  for (let tilt = -72; tilt <= 78; tilt += 6) {
    const a = (turn * Math.PI) / 180,
      b = (tilt * Math.PI) / 180;
    const way = new Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b));
    looks++;
    if (showsBack(eye, way)) backs++;
  }
for (const y of [0.4, 1.3, 3])
  for (let turn = 0; turn < 360; turn += 45) {
    const a = (turn * Math.PI) / 180,
      from = new Vector3(6 * Math.sin(a), y, 6 * Math.cos(a));
    for (let across = -0.8; across <= 0.8; across += 0.4)
      for (let up = 0.1; up <= 1.4; up += 0.26)
        for (let along = -2.2; along <= 2.3; along += 0.5) {
          looks++;
          if (showsBack(from, new Vector3(across, up, along).sub(from))) backs++;
        }
  }
materials.forEach((m, i) => (m.side = drawn[i]));
assert.ok(backs / looks < 0.002, `${backs} of ${looks} looks land on the back of a panel`);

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
assert.ok(rations.prado > 0);
console.log(
  'Prado drivetrain, springs, lamps, tyre clearance, closed panels, winch, hitch, dash and scores passed.',
);
