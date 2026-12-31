// node_modules/.bin/vite-node checks/sooty80.mjs
import assert from 'node:assert/strict';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { vehicles } from '../src/data/vehicles.ts';
import { hitchPoint } from '../src/data/trailers.ts';
import { rimRadius } from '../src/data/rims.ts';
import { VehicleModel } from '../src/render/vehicleModel.ts';
import { VehicleMaterial as M } from '../src/render/vehicleGeometry.ts';
import { vehicleLooks } from '../src/render/vehicleLooks.ts';
import { SOOTY80_DRIVING_LAMPS } from '../src/render/sooty80Gear.ts';
import { takeMountedSpares } from '../src/render/spares.ts';

const { tuning: t, cabin } = vehicles.sooty80;
// Toyota's 2,850 mm wheelbase, on 35-inch tyres.
assert.ok(Math.abs(t.wheels[2].z - t.wheels[0].z - 2.85) < 0.001);
assert.ok(Math.abs(t.wheelRadius * 2 - 35 * 0.0254) < 1e-9);

const model = new VehicleModel(t, true);
const parts = model.suspension.group.children.map((o) => o.name);
assert.equal(parts.filter((name) => name.startsWith('coil-')).length, 4);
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
const wheel = model.wheels[0].mesh.geometry;
for (const g of [model.body.geometry, wheel])
  for (const attr of Object.values(g.attributes)) assert.ok(attr.array.every(Number.isFinite));
// The drawn tyre is the size the truck drives on.
const p = wheel.getAttribute('position');
let far = 0;
for (let i = 0; i < p.count; i++) far = Math.max(far, Math.hypot(p.getY(i), p.getZ(i)));
assert.ok(Math.abs(far - t.wheelRadius) < 0.002, `tyre drawn at ${far}`);
assert.ok(rimRadius.sooty80 > 0.2 && rimRadius.sooty80 < 0.235);

const caster = new Raycaster();
const first = (origin, direction) => {
  caster.set(origin, direction.normalize());
  return caster.intersectObject(model.body)[0];
};
const ahead = (x, y) => first(new Vector3(x, y, -3), new Vector3(0, 0, 1));
// The bars must not cover the middle of a lamp.
for (const { x, y } of vehicleLooks.sooty80.lamps.head)
  assert.equal(ahead(x + 0.004, y).face.materialIndex, M.Headlamp, `headlamp at ${x}`);
for (const { x, y } of SOOTY80_DRIVING_LAMPS)
  for (const turn of [0, 1, 2, 3, 4, 5])
    assert.equal(
      ahead(x + 0.085 * Math.cos(turn), y + 0.085 * Math.sin(turn)).face.materialIndex,
      M.DrivingLamp,
    );
for (const side of [-1, 1]) {
  const lamp = first(new Vector3(side * 0.8, 0.425, 3), new Vector3(0, 0, -1));
  assert.equal(lamp.face.materialIndex, M.Red);
  // The snorkel is on the right only.
  const guard = first(new Vector3(side * 2, 0.69, -1), new Vector3(-side, 0, 0));
  assert.equal(guard.face.materialIndex, side > 0 ? M.Rubber : M.Paint);
}
// The rope leaves through the fairlead, and the trailer socket sits over the middle of the ball.
const winch = ahead(t.winchMount.x, t.winchMount.y);
assert.ok(Math.abs(winch.point.z - t.winchMount.z) < 0.035, `fairlead at ${winch.point.z}`);
const hitch = hitchPoint(t);
const ball = first(new Vector3(hitch.x, hitch.y, 3), new Vector3(0, 0, -1));
assert.ok(Math.abs(ball.point.z - hitch.z - 0.025) < 0.004, `ball at ${ball.point.z}, socket ${hitch.z}`);
assert.ok(cabin.eye.x > 0, 'right-hand drive');
const eye = new Vector3().copy(cabin.eye);
for (const { x } of Object.values(cabin.dials)) {
  const face = first(eye.clone(), new Vector3(x, cabin.dialY, cabin.dialZ).sub(eye));
  assert.equal(face.face.materialIndex, M.DialMarks);
}
for (const x of [-0.5, -0.2, 0.05, 0.38])
  for (const y of [0.92, 1.0, 1.08, 1.14]) {
    const hit = first(new Vector3(x, y, -1.2), new Vector3(0, 0, 1));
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
for (let turn = 0; turn < 360; turn += 12)
  for (let tilt = -72; tilt <= 78; tilt += 10) {
    const a = (turn * Math.PI) / 180,
      b = (tilt * Math.PI) / 180;
    looks++;
    if (showsBack(eye, new Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b))))
      backs++;
  }
for (const y of [0.4, 1.3, 3])
  for (let turn = 0; turn < 360; turn += 60) {
    const a = (turn * Math.PI) / 180,
      from = new Vector3(6 * Math.sin(a), y, 6 * Math.cos(a));
    for (let across = -0.8; across <= 0.8; across += 0.4)
      for (let up = 0.1; up <= 1.4; up += 0.32)
        for (let along = -2.2; along <= 2.3; along += 0.9) {
          looks++;
          if (showsBack(from, new Vector3(across, up, along).sub(from))) backs++;
        }
  }
// The same all round a tyre. Half the tread was once drawn inside out.
const tyre = new Mesh(
  wheel,
  materials.map(() => new MeshBasicMaterial({ side: DoubleSide })),
);
let tyreLooks = 0,
  tyreBacks = 0;
for (const x of [-2, -0.5, 0.5, 2])
  for (let turn = 0; turn < 6.28; turn += 0.52)
    for (const across of [-0.12, -0.04, 0.04, 0.12])
      for (let round = 0; round < 6.28; round += 0.31) {
        const from = new Vector3(x, 1.5 * Math.cos(turn), 1.5 * Math.sin(turn));
        const way = new Vector3(across, 0.415 * Math.cos(round), 0.415 * Math.sin(round)).sub(from);
        caster.set(from, way.normalize());
        const hit = caster.intersectObject(tyre)[0];
        tyreLooks++;
        if (hit?.face.materialIndex === M.Rubber && hit.face.normal.dot(way) > 0) tyreBacks++;
      }
materials.forEach((m, i) => (m.side = drawn[i]));
if (process.env.SHOW) console.log(`backs: body ${backs} of ${looks}, tyre ${tyreBacks} of ${tyreLooks}`);
assert.ok(
  tyreBacks / tyreLooks < 0.012,
  `${tyreBacks} of ${tyreLooks} looks land on the back of a tread block`,
);
assert.ok(backs / looks < 0.008, `${backs} of ${looks} looks land on the back of a panel`);

// Check both shoulders of each tyre against the guards, with the axles level and fully crossed up.
const bump = t.wheels[0].y - t.suspensionRestLength + t.suspensionTravel;
const droop = bump - 2 * (t.suspensionTravel + t.crawling.extraDroop);
const lock = (t.steering.maxAngleDeg * Math.PI) / 180;
const touching = [];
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
      for (const x of [-0.14, 0, 0.14, 0.155])
        for (const turn of [-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2]) {
          const from = pivot.localToWorld(new Vector3(out * x, 0, 0));
          const way = new Vector3(0, Math.cos(turn), Math.sin(turn)).applyQuaternion(pivot.quaternion);
          const hit = first(from, way);
          // The tread's edges are a little lower than its middle.
          if (hit && hit.distance < t.wheelRadius - (Math.abs(x) > 0.1 ? 0.012 : 0))
            touching.push(
              `tyre ${i}, ${x} across, ${turn} round, lock ${angle.toFixed(2)}: ${hit.distance.toFixed(3)} at ${hit.point
                .toArray()
                .map((n) => n.toFixed(2))}`,
            );
        }
    });
  }
assert.deepEqual(touching, []);
model.dispose();
console.log(
  'Sooty springs, boards, tyre size and clearance, lamps, closed panels, winch, hitch and dash passed.',
);
