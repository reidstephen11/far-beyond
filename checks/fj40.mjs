// node_modules/.bin/vite-node checks/fj40.mjs
// The FJ40's body against the real truck's figures, and against the parts of the game that use it.
import assert from 'node:assert/strict';
import { Raycaster, Vector3 } from 'three';
import { vehicles, FJ40_SNORKEL_HEAD } from '../src/data/vehicles.ts';
import { FJ40_FRONT_BUMPER } from '../src/data/vehicle.ts';
import { cabinSpaces } from '../src/data/cabins.ts';
import { hitchPoint } from '../src/data/trailers.ts';
import { VehicleModel } from '../src/render/vehicleModel.ts';
import { VehicleMaterial as M } from '../src/render/vehicleGeometry.ts';
import { sideAt } from '../src/render/fj40Shape.ts';
import { vehicleLooks } from '../src/render/vehicleLooks.ts';
import { takeMountedSpares } from '../src/render/spares.ts';

const { tuning: t, cabin } = vehicles.shortie;
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a.toFixed(3)}, not ${b}`);

const model = new VehicleModel(t, true);
assert.equal(model.root.name, '40-series-4wd');
assert.deepEqual(
  takeMountedSpares()
    .map((s) => s.facing)
    .sort(),
  ['back', 'up'],
);
for (const count of [4, 3, 2, 1, 0, 4]) {
  model.setPlanksOnRack(count);
  assert.equal(
    model.stowed.reduce((n, p) => n + p.boards, 0),
    count,
  );
}
for (const g of [model.body.geometry, model.wheels[0].mesh.geometry])
  for (const attr of Object.values(g.attributes)) assert.ok(attr.array.every(Number.isFinite));

const first = (origin, direction) =>
  new Raycaster(origin, direction.normalize()).intersectObject(model.body)[0];
const ahead = (x, y) => first(new Vector3(x, y, -3), new Vector3(0, 0, 1));
const above = (x, z) => first(new Vector3(x, 1.54, z), new Vector3(0, -1, 0));
// Toyota's figures for the hardtop: 2,285 mm between the axles, 1,665 mm wide and 2,000 mm high.
near(t.wheels[2].z - t.wheels[0].z, 2.285, 0.02, 'wheelbase');
near(above(0.02, 0.9).point.y + 0.12 + t.wheelRadius, 2.0, 0.02, 'height');
near(
  2 * first(new Vector3(2, 0.47, -1), new Vector3(-1, 0, 0)).point.x,
  1.665,
  0.02,
  'width over the guards',
);
for (const { x, y } of vehicleLooks.shortie.lamps.head)
  for (const [dx, dy] of [
    [0.01, 0.012],
    [-0.06, 0],
    [0.06, 0],
    [0, 0.06],
    [0, -0.06],
  ])
    assert.equal(ahead(x + dx, y + dy).face.materialIndex, M.Headlamp);
// The drawn bumper is the one that hits things.
near(ahead(0.7, FJ40_FRONT_BUMPER.cy).point.z, FJ40_FRONT_BUMPER.cz - FJ40_FRONT_BUMPER.hz, 0.03, 'bumper');
const hook = ahead(t.winchMount.x, t.winchMount.y);
near(hook.point.z, t.winchMount.z, 0.06, 'winch hook');
const hitch = hitchPoint(t);
const ball = first(new Vector3(hitch.x, hitch.y, 3), new Vector3(0, 0, -1));
near(ball.point.z, hitch.z + 0.025, 0.002, 'tow ball');
// The engine breathes through the head of the snorkel.
const head = first(new Vector3(FJ40_SNORKEL_HEAD.x, FJ40_SNORKEL_HEAD.y, -3), new Vector3(0, 0, 1));
near(head.point.z, FJ40_SNORKEL_HEAD.z, 0.12, 'snorkel head');
for (const side of [-1, 1]) {
  const lamp = first(new Vector3(side * 0.655, 0.128, 3), new Vector3(0, 0, -1));
  assert.equal(lamp.face.materialIndex, M.Red);
}

// A closed body: nothing shows through the roof, from above or from inside.
for (const x of [-0.6, -0.3, 0.02, 0.3, 0.6])
  for (const z of [0, 0.4, 0.86, 1.2, 1.7]) {
    const ceiling = first(new Vector3(x, 1.15, z), new Vector3(0, 1, 0));
    assert.ok(ceiling.point.y < 1.42, `ceiling at ${x}, ${z}`);
    assert.ok(above(x, z).point.y > 1.34, `roof at ${x}, ${z}`);
  }

assert.ok(cabin.eye.x > 0, 'right-hand drive');
const eye = new Vector3().copy(cabin.eye);
for (const { x, y } of Object.values(cabin.dials)) {
  const face = first(eye, new Vector3(x + 0.03, (y ?? cabin.dialY) + 0.02, cabin.dialZ).sub(eye));
  assert.equal(face.face.materialIndex, M.DialMarks, `dial at ${x}`);
}
for (const x of [-0.6, -0.3, 0, 0.3, 0.6])
  for (const y of [1.02, 1.12, 1.22, 1.29])
    assert.equal(ahead(x, y).face.materialIndex, M.Glass, `nothing in front of the windscreen at ${x}, ${y}`);

// The water in the cab stays inside the doors.
const space = cabinSpaces.shortie;
for (let z = space.front; z <= 1.6; z += 0.1) {
  const wide =
    space.nose.halfWidth +
    (space.halfWidth - space.nose.halfWidth) *
      Math.min(1, Math.max(0, (z - space.front) / (space.nose.from - space.front)));
  assert.ok(wide < sideAt(0.4, z), `cab water at ${z.toFixed(2)}`);
}
model.dispose();
console.log('FJ40 size, lamps, bumper, winch, hitch, snorkel, roof, dash, windscreen and cab passed.');
