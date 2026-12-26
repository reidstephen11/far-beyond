// node_modules/.bin/vite-node checks/damage.mjs
import assert from 'node:assert/strict';
import { vehicles } from '../src/data/vehicles.ts';
import { willysCanvas, willysFolded } from '../src/data/willys.ts';
import { wearTuning } from '../src/data/tools.ts';
import { SurfaceId } from '../src/data/surfaces.ts';
import { loadRapier, Physics } from '../src/sim/physics.ts';
import { Vehicle } from '../src/sim/vehicle/vehicle.ts';
import { createCondition } from '../src/sim/vehicle/condition.ts';
import { updateWear } from '../src/sim/vehicle/wear.ts';
import { updateDamage } from '../src/sim/vehicle/damage.ts';
import { VehicleModel } from '../src/render/vehicleModel.ts';
import { VehicleMaterial as M } from '../src/render/vehicleGeometry.ts';

const R = await loadRapier();
// A narrow post catches just one bumper corner. Test both creation orders
// because the contact normal depends on which body the solver sees first.
function crash(id, side, postFirst, shortPost = false) {
  const physics = new Physics(R);
  physics.world.gravity = { x: 0, y: 0, z: 0 };
  const post = () =>
    physics.addStaticBox(
      {
        x: side * 0.67,
        // The MB bumper sits below the original post. Keep the same overlap at the corner.
        y: id === 'willys' ? 0.1 : 0.33,
        z: shortPost ? -3 : -3.5,
        hx: 0.12,
        hy: 0.17,
        hz: shortPost ? 0.12 : 0.36,
        yaw: 0,
      },
      SurfaceId.Wood,
    );
  if (postFirst) post();
  const v = new Vehicle('crash', physics, vehicles[id].tuning, { x: 0, y: 0, z: 0, headingDeg: 0 });
  if (!postFirst) post();
  v.body.setLinvel({ x: 0, y: 0, z: -11 }, true);
  for (let i = 0; i < 24 && !v.condition.dents.length; i++) {
    physics.step();
    v.postStep(1 / 60);
    updateWear(v, 1 / 60);
  }
  const [hit] = v.condition.dents;
  assert.ok(
    hit && hit.x * side > 0.4 && hit.z < -1.5 && hit.nz > 0.6 && hit.depth > 0.02,
    id + ' corner ' + JSON.stringify(hit),
  );
  physics.free();
  return hit;
}
for (const id of [
  'jeep',
  'shortie',
  'ranger',
  'gq',
  'perentie',
  'rodeo',
  'triton',
  'sooty80',
  'willys',
  'rangie',
  'bronco',
  'bigbronco',
  'f150',
  'prado',
  'xlt',
]) {
  const left = crash(id, -1, true),
    right = crash(id, 1, false);
  assert.ok(Math.abs(left.z - right.z) < 0.2, id + ' bumper');
}
// The shorter post rides over the Rodeo bar and jams against the guard.
crash('rodeo', -1, true, true);
const physics = new Physics(R);
const v = new Vehicle('wear', physics, vehicles.jeep.tuning, { x: 0, y: 0, z: 0, headingDeg: 0 });
const dt = 1 / 60;
v.lastImpact = 12;
assert.equal(updateWear(v, dt), false);
assert.equal(v.condition.dents.length, 0, 'speed change without body contact');
const hit = v.bodyContact;
Object.assign(hit, {
  point: { x: -0.73, y: 0.54, z: 0 },
  inward: { x: 1, y: 0, z: 0 },
  impulse: v.mass * 0.3,
  rub: 4,
});
for (let i = 0; i < 60; i++) assert.equal(updateWear(v, dt), false);
assert.equal(v.condition.dents.length, 1);
assert.equal(v.condition.dents[0].depth, 0, 'one scuff with no metal deformation');

// The Jeep draws its badge on a canvas at construction time.
globalThis.document = { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }) };
const model = new VehicleModel(v.tuning, true);
const { position, normal, bodyMark, materialSlot } = model.body.geometry.attributes;
const start = position.array.slice(),
  originalNormals = normal.array.slice();
const marked = (slot, side = 0) =>
  materialSlot.array.some(
    (s, i) => s === slot && bodyMark.getZ(i) > 0 && (!side || Math.sign(start[i * 3]) === side),
  );
model.applyCondition(v.condition);
assert.ok(marked(M.Paint, -1) && !marked(M.Paint, 1));
assert.equal(position.version, 0);
hit.impulse = v.mass * 3;
assert.equal(updateWear(v, dt), true);
model.applyCondition(v.condition);
const depth = v.condition.dents[0].depth;
assert.ok(depth > 0 && !marked(M.Glass));
for (let i = 0; i < 9; i++) updateWear(v, dt);
assert.equal(v.condition.dents[0].depth, wearTuning.dentMaxDepth);
model.applyCondition(v.condition);
assert.ok(marked(M.Glass, -1) && !marked(M.Glass, 1));
model.setCockpitView(true);
assert.ok(model.body.material[M.Glass].visible);
model.beams.set('high');
const full = model.beams.strengths.head;
v.condition.dents.push(crash('jeep', -1, false));
model.applyCondition(v.condition);
assert.ok(marked(M.Headlamp, -1) && !marked(M.Headlamp, 1));
assert.equal(model.beams.strengths.head, full / 2);
v.condition.dents.push(crash('jeep', 1, true));
model.applyCondition(v.condition);
assert.equal(model.beams.strengths.head, 0);
const version = position.version;
model.applyCondition(v.condition);
assert.equal(position.version, version, 'unchanged body should not be uploaded again');
assert.ok(position.array.some((x, i) => Math.abs(x - start[i]) > 0.09));
assert.ok(normal.array.every(Number.isFinite));
model.applyCondition(createCondition());
assert.deepEqual(position.array, start);
assert.deepEqual(normal.array, originalNormals);
assert.equal(model.beams.strengths.head, full);
assert.ok(bodyMark.array.every((x) => x === 0));
model.dispose();

// The much lower MB bumper must still bend and break only the struck lamp.
const mb = new VehicleModel(vehicles.willys.tuning, true);
const mbCondition = createCondition();
mb.beams.set('high');
const intact = mb.beams.strengths.head;
const mbPositions = mb.body.geometry.attributes.position;
const straight = mbPositions.array.slice();
mbCondition.dents.push(crash('willys', -1, false));
mb.applyCondition(mbCondition);
assert.equal(mb.beams.strengths.head, intact / 2);
assert.ok(mbPositions.array.some((x, i) => Math.abs(x - straight[i]) > 0.09));
mb.setCockpitView(true);
assert.ok(mb.body.material[M.Glass].visible, 'a severe hit cracks the split screen');
const down = new VehicleModel(willysFolded);
down.applyCondition(mbCondition);
const folded = down.body.geometry.attributes;
const cracked = () => folded.materialSlot.array.some((s, i) => s === M.Glass && folded.bodyMark.getZ(i) > 0);
assert.ok(cracked(), 'folded glass cracks on the bonnet');
down.applyCondition(createCondition());
assert.ok(!cracked());
down.dispose();
mbCondition.dents.push(crash('willys', 1, true));
mb.applyCondition(mbCondition);
assert.equal(mb.beams.strengths.head, 0);
mb.applyCondition(createCondition());
assert.deepEqual(mbPositions.array, straight);
assert.equal(mb.beams.strengths.head, intact);
mb.dispose();

// The rear bow bends under a rollover. The flexible window cannot shatter.
const canopy = new VehicleModel(willysCanvas);
const cloth = canopy.body.geometry.attributes.position;
const before = cloth.array.slice();
canopy.setCockpitView(true);
canopy.applyBodyDamage([{ x: -0.18, y: 1.31, z: 1.51, nx: 0, ny: -1, nz: 0, depth: 0.22, radius: 0.5 }]);
assert.ok(cloth.array.some((x, i) => before[i] - x > 0.09));
assert.ok(!canopy.body.material[M.Glass].visible);
canopy.applyBodyDamage([]);
assert.deepEqual(cloth.array, before);
canopy.applyCondition(mbCondition);
assert.ok(canopy.body.material[M.Glass].visible, 'raised screen still cracks with canvas fitted');
canopy.dispose();

// A long drive can fill the list. Even then, a new hit must not
// resurrect damaged glass or lights on another corner.
const fullList = Array.from({ length: wearTuning.maxDents }, (_, i) => ({
  ...v.condition.dents[1],
  z: -2 + i * 0.12,
  depth: wearTuning.lensDepth,
}));
v.condition.dents = fullList.slice();
hit.point.x = 0.76;
hit.inward.x = -1;
hit.impulse = v.mass * 8;
updateWear(v, dt);
assert.deepEqual(v.condition.dents, fullList);
v.condition.dents[1] = { ...fullList[1], depth: 0 };
assert.equal(updateWear(v, dt), true);
assert.equal(v.condition.dents.length, wearTuning.maxDents);
assert.ok(v.condition.dents[1].depth > wearTuning.lensDepth);

// Spinning over a ledge does not grind away rubber in mid air. Sustained
// spinning under load still takes the tyre all the way down to the rim.
v.lastImpact = 0;
const tyre = v.wheels[0];
Object.assign(tyre, { contact: true, surface: SurfaceId.Rock, load: 0, spin: 1 });
v.drivetrain.rpm = v.tuning.engine.redlineRpm;
for (let i = 0; i < 450; i++) updateDamage(v, dt);
assert.equal(v.condition.abrasion[0], 0);
tyre.load = (v.mass * 9.81) / 4;
for (let i = 0; i < 4500; i++) updateDamage(v, dt);
assert.equal(v.condition.tyres[0], 0);
v.lastImpact = 18;
v.lastImpactDir.z = 1;
updateDamage(v, dt);
assert.equal(v.condition.engine, 0);
physics.free();
console.log(
  'Every vehicle, both corners, scuffs, dents, glass, lights, retry, tyre wear and engine failure passed.',
);
