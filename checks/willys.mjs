// node_modules/.bin/vite-node checks/willys.mjs
import assert from 'node:assert/strict';
import { challenges, tracker, loadBest } from '../challenges/challenge.js';
import { willysCanvas, willysFolded, willysFor } from '../src/data/willys.ts';
import { engineSynthTunings } from '../src/data/audio.ts';
import { vehicleLoadout, vehicles } from '../src/data/vehicles.ts';
import { packLimitKg, loadKg } from '../src/data/packing.ts';
import { engineTorque, combustionTorque, frictionTorque } from '../src/sim/vehicle/drivetrain.ts';
import { createTransferState, shiftTransfer, frontDriven } from '../src/sim/vehicle/transferCase.ts';
import { VehicleMaterial as M } from '../src/render/vehicleGeometry.ts';
import { VehicleModel } from '../src/render/vehicleModel.ts';
import { measureWheel } from '../src/render/wheelBack.ts';
import { vehicleLooks } from '../src/render/vehicleLooks.ts';
import { takeMountedSpares } from '../src/render/spares.ts';

const { tuning: t, cabin } = vehicles.willys;
const near = (a, b, epsilon = 0.00001) => assert.ok(Math.abs(a - b) < epsilon, a + ' vs ' + b);
assert.equal(t.mass, 1113);
assert.ok(cabin.eye.x < 0 && cabin.steeringWheel.centre.x === cabin.eye.x);
near(t.wheels[1].x - t.wheels[0].x, 1.245);
near(t.wheels[2].z - t.wheels[0].z, 2.032);
near((engineTorque(t, 4000) * 4000 * Math.PI) / 30 / 745.7, 54, 0.05);
near(combustionTorque(t, 4000, 1) - frictionTorque(t, 4000, 1), engineTorque(t, 4000));
assert.deepEqual(engineSynthTunings.willys.firingOrder, [1, 3, 4, 2]);
assert.equal(t.engine.idleRpm, engineSynthTunings.willys.idleRpm);
assert.equal(t.gearbox.kind, 'manual');
assert.deepEqual(t.gearbox.ratios, [2.665, 1.564, 1]);
assert.equal(t.gearbox.reverse, 3.554);
assert.equal(t.gearbox.finalDrive, 4.88);
const transfer = createTransferState();
for (const mode of ['4L', '2H', '4H']) {
  assert.ok(shiftTransfer(t, transfer, 0));
  assert.equal(transfer.mode, mode);
  assert.equal(frontDriven(t, transfer), mode !== '2H');
}
assert.equal(t.ranges.low.ratio, 1.97);
const load = vehicleLoadout({ fuel: 100, plugs: 2, spares: 1, jerryCans: 1 }, t.id);
near(load.fuel, 56.78);
near(packLimitKg(load, t.id) - loadKg(load, t.id), 363);

globalThis.document = { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }) };
const model = new VehicleModel(t);
const { max, min } = model.body.geometry.boundingBox;
near(max.x - min.x, 1.575, 0.002);
near(max.z - min.z, 3.359, 0.002);
const fit = measureWheel(model.wheels[0].mesh.geometry);
near(fit.bead, 0.2032);
near(fit.halfWidth * 2, t.wheelWidth);
const [spare] = takeMountedSpares();
assert.ok(spare.position.x > 0 && spare.facing === 'back');
const hub = t.wheels[0].y - t.suspensionRestLength + 9.81 / (4 * t.springStiffness);
model.poseWheels(Array(4).fill(hub));
near(t.wheelRadius - hub + t.towPoint.y, 0.533);
// The spare sets the overall height with the screen down.
near(t.wheelRadius - hub + spare.position.y + spare.radius, 1.321, 0.002);
for (const axle of model.suspension.axles) {
  axle.geometry.computeBoundingBox();
  near(t.wheelRadius + axle.geometry.boundingBox.min.y, 0.222);
}
for (const n of [4, 3, 2, 1, 0, 4]) {
  model.setPlanksOnRack(n);
  assert.equal(
    model.stowed.reduce((sum, place) => sum + place.boards, 0),
    n,
  );
}
// Raycast through all nine slots, then onto each headlight. Counting the
// shapes alone would miss a triangle drawn over a punched hole.
const { Raycaster, Vector3 } = await import('three');
function noseAt(x, y) {
  const ray = new Raycaster(new Vector3(x, y, -2), new Vector3(0, 0, 1));
  return ray.intersectObject(model.body)[0];
}
for (let slot = -4; slot <= 4; slot++) {
  assert.ok(noseAt(slot * 0.064, 0.37).point.z > -1.27);
  if (slot < 4) near(noseAt((slot + 0.5) * 0.064, 0.37).point.z, -1.298);
}
for (const lamp of vehicleLooks.willys.lamps.head) {
  const hit = noseAt(lamp.x + 0.006, lamp.y);
  assert.equal(hit.face.materialIndex, M.Headlamp);
}
// Follow the bonnet over both lamps. The rolled edge and grille must meet
// all the way round, without a line of sight into the engine bay.
function bonnetHeight(x, z) {
  const down = new Raycaster(new Vector3(x, 0.7, z), new Vector3(0, -1, 0));
  return down.intersectObject(model.body)[0].point.y;
}
for (const x of [-0.48, -0.435, -0.374, -0.245, 0, 0.245, 0.374, 0.435, 0.48]) {
  const crown = bonnetHeight(x, -1.299);
  for (const drop of [0.002, 0.005, 0.009, 0.015]) {
    const hit = noseAt(x, crown - drop);
    assert.ok(hit && hit.point.z <= -1.297, 'Open bonnet seam at x=' + x + ', drop=' + drop);
  }
}
// Outside the hinge, the seal sits just under the paint on both sides.
for (const x of [-0.53, -0.48, 0.48, 0.53]) {
  const recess = bonnetHeight(x, -0.46) - bonnetHeight(x, -0.447);
  assert.ok(recess > 0 && recess < 0.005, 'Bonnet seal out of line at x=' + x);
}
const { instruments } = model;
instruments.update(
  {
    speed: 30 * 0.44704,
    wheels: t.wheels.map(() => ({ steer: 0.1 })),
    drivetrain: { rpm: 2000, engineRunning: true },
    condition: { fuel: load.fuel / 2, engineHeat: 0.5 },
    differentials: {},
    lights: 'off',
    handbrake: true,
  },
  1,
);
near(instruments.wheel.rotation.z, -1.3);
near(instruments.needles.speed.rotation.z, 0);
near(instruments.needles.rpm.rotation.z, 0);
near(instruments.needles.oil.rotation.z, -Math.PI * 0.15);
near(instruments.auxiliary.temp.rotation.z, 0);
near(instruments.auxiliary.amps.rotation.z, -Math.PI * 0.15);
near(instruments.handbrake.position.z, cabin.handbrake.base.z);
model.dispose();

const folded = new VehicleModel(willysFolded);
near(t.wheelRadius - hub + folded.body.geometry.boundingBox.max.y, 1.321, 0.002);
assert.ok(willysFolded.bodyBoxes.every((b) => b.cy + b.hy < 0.871));
const { position, materialSlot } = folded.body.geometry.attributes;
let glassVertices = 0;
for (let i = 0; i < position.count; i++) {
  if (materialSlot.getX(i) !== M.Glass) continue;
  glassVertices++;
  near(position.getY(i), 0.652, 0.002);
  assert.ok(position.getZ(i) < -0.8 && position.getZ(i) > -1.25);
}
assert.ok(glassVertices > 0);
folded.setCockpitView(true);
assert.ok(folded.body.material[M.Glass].visible);
folded.dispose();
assert.equal(willysFor(undefined), t);
assert.equal(willysFor('canvas'), willysCanvas);
assert.equal(willysFor('down'), willysFolded);
const top = new VehicleModel(willysCanvas);
near(t.wheelRadius - hub + top.body.geometry.boundingBox.max.y, 1.772, 0.002);
near(t.wheelRadius - hub + Math.max(...willysCanvas.bodyBoxes.map((b) => b.cy + b.hy)), 1.772, 0.002);
const behind = (x) =>
  new Raycaster(new Vector3(x, 1.04, 2), new Vector3(0, 0, -1)).intersectObject(top.body)[0];
assert.equal(behind(0.015).face.materialIndex, M.Glass);
assert.equal(behind(0.48).face.materialIndex, M.Fabric);
const throughSides = new Raycaster(new Vector3(1, cabin.eye.y, cabin.eye.z), new Vector3(-1, 0, 0));
assert.equal(throughSides.intersectObject(top.body).length, 0);
top.dispose();

// Each shape can hit different branches. Keep older open-cab times and
// test the same scored finish in all three configurations and in rain.
const scores = new Map();
const store = { getItem: (k) => scores.get(k), setItem: (k, v) => scores.set(k, v) };
const def = challenges.hutrun;
for (const [style, weather, time] of [
  ['open', undefined, 15],
  ['canvas', undefined, 17],
  ['down', undefined, 19],
  ['canvas', 'rain', 21],
]) {
  const run = tracker(def, 'willys', store, weather, style);
  assert.equal(run.best, null);
  assert.ok(run.update({ phase: 'finished', time, retryAt: 0, retries: 0 }).newBest);
  assert.equal(loadBest(def, 'willys', store, 'wire', weather, style).time, time);
}
assert.equal(loadBest(def, 'willys', store).time, 15);
assert.ok(scores.has('far-beyond-challenge-hutrun-willys'));
console.log(
  'Willys MB dimensions, wheels, clearance, 54 hp, gears, drive modes, load, grille, lights, cockpit, folded screen, canvas, sightlines and separate records passed.',
);
