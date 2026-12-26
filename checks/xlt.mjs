// node_modules/.bin/vite-node checks/xlt.mjs
import assert from 'node:assert/strict';
import { DoubleSide, Raycaster, Vector3 } from 'three';
import { vehicles } from '../src/data/vehicles.ts';
import { engineSynthTunings } from '../src/data/audio.ts';
import { hitchPoint } from '../src/data/trailers.ts';
import { VehicleModel } from '../src/render/vehicleModel.ts';
import { VehicleMaterial as M } from '../src/render/vehicleGeometry.ts';
import { vehicleLooks } from '../src/render/vehicleLooks.ts';
import { takeMountedSpares } from '../src/render/spares.ts';
import { createTransferState, shiftTransfer } from '../src/sim/vehicle/transferCase.ts';
import { challenges, tracker, loadBest, rations } from '../challenges/challenge.js';

const { tuning: t, cabin } = vehicles.xlt;
// Ford's 3,220 mm wheelbase and 1,560 mm track, on 265/65R17 tyres.
assert.ok(Math.abs(t.wheels[2].z - t.wheels[0].z - 3.22) < 0.001);
assert.ok(Math.abs(Math.abs(t.wheels[1].x - t.wheels[0].x) - 1.56) < 0.001);
assert.ok(Math.abs(t.wheelRadius * 2 - (17 * 0.0254 + 2 * 0.65 * 0.265)) < 0.001);
assert.equal(t.engine.fuel.tankLitres, 80);
assert.equal(engineSynthTunings.xlt.starter.seconds, t.engine.crankSeconds);
assert.deepEqual(engineSynthTunings.xlt.firingOrder, [1, 2, 4, 5, 3]);
assert.deepEqual(t.gearbox.ratios, [4.171, 2.342, 1.521, 1.143, 0.867, 0.691]);
// Part-time four-wheel drive: 2H, 4H and 4L.
const transfer = createTransferState();
const modes = new Set([transfer.mode]);
for (let i = 0; i < 4; i++) {
  shiftTransfer(t, transfer, 0);
  modes.add(transfer.mode);
}
assert.ok(modes.has('2H') && modes.has('4L'));

const model = new VehicleModel(t, true);
// Coils in front, leaves behind, and the spare under the tray.
const parts = model.suspension.group.children.map((o) => o.name);
assert.equal(parts.filter((name) => name.startsWith('coil-')).length, 2);
assert.ok(parts.includes('rear-leaf-springs'));
assert.deepEqual(
  takeMountedSpares().map((s) => s.facing),
  ['down'],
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
const { head } = vehicleLooks.xlt.lamps;
for (const { x, y } of head) assert.equal(ahead(x + 0.01, y + 0.012).face.materialIndex, M.Headlamp);
for (const side of [-1, 1]) {
  const lamp = first(new Vector3(side * 0.77, 0.66, 3), new Vector3(0, 0, -1));
  assert.equal(lamp.face.materialIndex, M.Red);
  // The fuel door is on the left only: look for its shut line.
  const door = first(new Vector3(side * 2, 0.55, 1.22), new Vector3(-side, 0, 0));
  assert.equal(door.face.materialIndex, side < 0 ? M.Rubber : M.Paint);
}
const winch = t.winchMount;
// The car has no winch: the rope is made fast to the recovery eye under the bumper.
const eyelet = first(new Vector3(winch.x, winch.y - 0.5, winch.z + 0.012), new Vector3(0, 1, 0));
assert.equal(eyelet.face.materialIndex, M.Metal);
// Its number plate and P plates, front and back. White print sits on the paint.
for (const [x, y, z, way] of [
  [0, 0.12, -4, 1],
  [0.012, 0.12, 4, -1],
  [-0.62, 0.93, 4, -1],
])
  assert.ok(first(new Vector3(x, y, z), new Vector3(0, 0, way)), 'a plate is there');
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
  for (const y of [0.96, 1.02, 1.08, 1.15]) {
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
assert.ok(rations.xlt > 0);
console.log(
  'Ranger XLT drivetrain, springs, lamps, tyre clearance, closed panels, winch, hitch, dash and scores passed.',
);
