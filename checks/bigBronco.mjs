// node_modules/.bin/vite-node checks/bigBronco.mjs
import assert from 'node:assert/strict';
import { Raycaster, Vector3 } from 'three';
import { vehicles } from '../src/data/vehicles.ts';
import { engineSynthTunings } from '../src/data/audio.ts';
import { hitchPoint } from '../src/data/trailers.ts';
import { VehicleModel } from '../src/render/vehicleModel.ts';
import { IdleLope } from '../src/render/idleLope.ts';
import { VehicleMaterial as M } from '../src/render/vehicleGeometry.ts';
import { vehicleLooks } from '../src/render/vehicleLooks.ts';
import { takeMountedSpares } from '../src/render/spares.ts';
import { createTransferState, shiftTransfer } from '../src/sim/vehicle/transferCase.ts';
import { challenges, tracker, loadBest, rations } from '../challenges/challenge.js';

const { tuning: t, cabin } = vehicles.bigbronco;
// Ford's 104-inch wheelbase, 42-inch tyres and a V8 on the C6's ratios.
assert.ok(Math.abs(t.wheels[2].z - t.wheels[0].z - 104 * 0.0254) < 0.002);
assert.ok(Math.abs(t.wheelRadius * 2 - 42 * 0.0254) < 0.002);
assert.deepEqual(t.gearbox.ratios, [2.46, 1.46, 1]);
assert.equal(engineSynthTunings.bigbronco.firingOrder.length, 8);
assert.equal(engineSynthTunings.bigbronco.starter.seconds, t.engine.crankSeconds);
const transfer = createTransferState();
const modes = [];
for (let i = 0; i < 3; i++) {
  assert.ok(shiftTransfer(t, transfer, 0));
  modes.push(transfer.mode);
}
assert.deepEqual(modes.toSorted(), ['2H', '4H', '4L']);

// The big cam surges at idle, on the tacho and in the body, then clears with throttle and revs.
const swing = (id, rpm, throttle) => {
  const lope = new IdleLope(id);
  let low = 0,
    high = 0,
    rock = 0;
  for (let i = 0; i < 600; i++) {
    lope.update(true, rpm, throttle, 1 / 60);
    low = Math.min(low, lope.rpm);
    high = Math.max(high, lope.rpm);
    rock = Math.max(rock, Math.abs(lope.rock));
  }
  return { range: high - low, rock };
};
const idle = swing('bigbronco', t.engine.idleRpm, 0);
assert.ok(idle.range > 120 && idle.range < 220 && idle.rock > 0.002 && idle.rock < 0.005);
for (const calm of [swing('bigbronco', 2500, 0), swing('bigbronco', 850, 1), swing('rangie', 750, 0)])
  assert.ok(calm.range === 0 && calm.rock === 0);

const model = new VehicleModel(t, true);
assert.equal(model.root.name, 'ford-bronco-79-trail-rig');
assert.equal(model.suspension.group.children.filter((o) => o.name.startsWith('coil-')).length, 4);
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
// White letters stand on the outer sidewall, clear of the rim and below the tread's spin blur.
{
  const g = model.wheels[0].mesh.geometry,
    { bead } = g.userData.wheelFit;
  const p = g.getAttribute('position'),
    slot = g.getAttribute('materialSlot');
  let letters = 0;
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getY(i), p.getZ(i));
    // The brake behind the rim uses the same material.
    if (slot.getX(i) !== M.Fabric || r < bead) continue;
    assert.ok(p.getX(i) > 0.15 && p.getX(i) < t.wheelWidth / 2);
    assert.ok(r > bead + 0.03 && r < bead + 0.45 * (t.wheelRadius - bead));
    letters++;
  }
  assert.ok(letters > 0);
}
for (const g of [model.body.geometry, model.wheels[0].mesh.geometry])
  for (const attr of Object.values(g.attributes)) assert.ok(attr.array.every(Number.isFinite));

const first = (origin, direction) =>
  new Raycaster(origin, direction.normalize()).intersectObject(model.body)[0];
const ahead = new Vector3(0, 0, 1);
const lamps = vehicleLooks.bigbronco.lamps;
assert.equal(lamps.roof.length, 4);
for (const [pair, mat, dx, dy] of [
  [lamps.head, M.Headlamp, 0.08, 0.05],
  [lamps.roof, M.DrivingLamp, 0.05, 0],
])
  for (const { x, y } of pair)
    for (const k of [-1, 1])
      assert.equal(first(new Vector3(x + k * dx, y + k * dy, -3), ahead.clone()).face.materialIndex, mat);
for (const side of [-1, 1]) {
  assert.equal(first(new Vector3(side * 0.76, 0.35, -3), ahead.clone()).face.materialIndex, M.Amber);
  assert.equal(
    first(new Vector3(side * 0.915, 0.65, 3), new Vector3(0, 0, -1)).face.materialIndex,
    M.Red,
    'tail lamp',
  );
}
const winch = t.winchMount;
const hook = first(new Vector3(winch.x, winch.y, -3), ahead.clone());
assert.equal(hook.face.materialIndex, M.Paint);
assert.ok(Math.abs(hook.point.z - winch.z) < 0.025);
// The trailer socket must coincide with the centre of the 50 mm ball.
const hitch = hitchPoint(t);
const ball = first(new Vector3(hitch.x, hitch.y, 3.5), new Vector3(0, 0, -1));
assert.ok(Math.abs(ball.point.z - hitch.z - 0.025) < 0.001);
// Left-hand drive, with every dial in view of the driver and nothing in front of the screen.
assert.ok(cabin.eye.x < 0);
const eye = new Vector3().copy(cabin.eye);
for (const { x } of Object.values(cabin.dials)) {
  const face = first(eye, new Vector3(x, cabin.dialY + 0.01, cabin.dialZ).sub(eye));
  assert.equal(face.face.materialIndex, M.DialMarks);
}
for (const y of [1.06, 1.12, 1.2, 1.3]) {
  const hit = first(new Vector3(cabin.eye.x, y, -0.95), ahead.clone());
  assert.equal(hit.face.materialIndex, M.Glass, 'dash must stay behind windscreen');
}

// The whole tyre must clear the arches, housings, bed, chassis and bars at full bump, level and with
// the axles crossed to the end of their springs, at both ends of the steering. A wheel with no load
// can hang further still in the simulation; there only the arch over the tyre is checked, as on the
// Range Rover. No driving inputs or terrain changes.
const bump = t.wheels[0].y - t.suspensionRestLength + t.suspensionTravel;
const droop = t.wheels[0].y - t.suspensionRestLength - t.crawling.extraDroop;
const hanging = bump - 2 * (t.suspensionTravel + t.crawling.extraDroop);
const lock = (t.steering.maxAngleDeg * Math.PI) / 180;
const position = model.body.geometry.attributes.position;
const index = model.body.geometry.index;
const point = new Vector3();
let tightest = Infinity;
const intrusions = new Set();
for (const heights of [
  [bump, bump, bump, bump],
  [bump, droop, droop, bump],
  [droop, bump, bump, droop],
  [bump, hanging, hanging, bump],
  [hanging, bump, bump, hanging],
])
  for (const angle of [-lock, 0, lock]) {
    model.poseWheels(heights, [angle, angle, 0, 0]);
    model.root.updateMatrixWorld(true);
    model.wheels.forEach(({ pivot }, i) => {
      if (heights[i] !== bump) return;
      const extreme = heights.includes(hanging);
      for (const x of extreme ? [-0.08, 0.08] : [-0.13, 0, 0.13])
        for (let a = extreme ? 0 : -100; a <= (extreme ? 0 : 100); a += 10) {
          const spoke = new Vector3(0, Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180));
          const from = pivot.localToWorld(new Vector3(x, 0, 0));
          const hit = first(from, spoke.applyQuaternion(pivot.quaternion));
          if (hit) tightest = Math.min(tightest, hit.distance - t.wheelRadius);
          if (hit && hit.distance < t.wheelRadius + 0.004)
            intrusions.add(`wheel ${i} at ${hit.point.toArray().map((n) => n.toFixed(2))}`);
        }
      if (extreme) return;
      // No body corner inside the tyre itself.
      const inverse = pivot.matrixWorld.clone().invert();
      for (let k = 0; k < index.count; k++) {
        point.fromBufferAttribute(position, index.getX(k)).applyMatrix4(inverse);
        const inside =
          Math.abs(point.x) < t.wheelWidth / 2 && Math.hypot(point.y, point.z) < t.wheelRadius - 0.02;
        if (inside)
          intrusions.add(
            `wheel ${i} at ${new Vector3()
              .fromBufferAttribute(position, index.getX(k))
              .toArray()
              .map((n) => n.toFixed(2))}`,
          );
      }
    });
  }
model.dispose();
assert.deepEqual([...intrusions].sort(), [], 'body parts inside a tyre');
const scores = new Map();
const store = { getItem: (k) => scores.get(k), setItem: (k, v) => scores.set(k, v) };
const run = tracker(challenges.hutrun, t.id, store);
assert.ok(run.update({ phase: 'finished', time: 43, retryAt: 0, retries: 0 }).newBest);
assert.equal(loadBest(challenges.hutrun, t.id, store).time, 43);
assert.equal(loadBest(challenges.hutrun, 'rangie', store), null);
assert.ok(rations.bigbronco > 0);
console.log(
  `Bronco '79 drivetrain, lumpy idle, lights, arches (${(tightest * 1000).toFixed(0)} mm spare), cage, trailer, dash and scores passed.`,
);
