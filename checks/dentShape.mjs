// node_modules/.bin/vite-node checks/dentShape.mjs
// The collision boxes' corners move in with the dents on every vehicle, and go back after.
import assert from 'node:assert/strict';
import { vehicles } from '../src/data/vehicles.ts';
import { willysCanvas, willysFolded } from '../src/data/willys.ts';
import { loadRapier, Physics } from '../src/sim/physics.ts';
import { Vehicle } from '../src/sim/vehicle/vehicle.ts';
import { addDentPush, limitPush } from '../src/sim/vehicle/dentShape.ts';
import { ShapeType } from '@dimforge/rapier3d-compat';

const R = await loadRapier();
const idle = { throttle: 0, brake: 0, steer: 0 };
const tunings = Object.entries(vehicles).map(([id, v]) => [id, v.tuning]);
tunings.push(['willys canvas', willysCanvas], ['willys folded', willysFolded]);

for (const [id, t] of tunings) {
  const physics = new Physics(R);
  physics.world.gravity = { x: 0, y: 0, z: 0 };
  const v = new Vehicle('dents', physics, t, { x: 0, y: 0, z: 0, headingDeg: 0 });
  const step = () => {
    v.step(idle, 1 / 60);
    physics.step();
  };
  const boxes = t.bodyBoxes;
  const shapes = () => boxes.map((_, k) => v.colliders[k].shape.type);
  step();
  const mass = v.body.mass();
  // The outermost box corner at each end that takes dents.
  for (const end of [-1, 1])
    for (const side of [-1, 1]) {
      const dents = v.condition.dents;
      const name = `${id} ${end < 0 ? 'front' : 'rear'} ${side < 0 ? 'left' : 'right'}`;
      const reach = (b) => end * (b.cz + end * b.hz) + Math.max(0, side * b.cx + b.hx);
      const k = boxes.reduce(
        (best, b, i) => (b.cy + b.hy > 0.13 && (best < 0 || reach(b) > reach(boxes[best])) ? i : best),
        -1,
      );
      const b = boxes[k];
      const p = { x: b.cx + side * b.hx, y: b.cy, z: b.cz + end * b.hz };
      const dent = (from, depth) => ({ ...from, nx: 0, ny: 0, nz: -end, depth, radius: 0.43 + depth * 2.55 });
      const at = (q) => ({ x: q.x + v.position.x, y: q.y + v.position.y, z: q.z + v.position.z });
      const on = (q) => boxes.some((_, i) => v.colliders[i].containsPoint(at(q)));
      // Just inside the corner, and the middle of the same face (a bumper's end cap has none).
      const tip = { x: p.x - side * 0.02, y: p.y, z: p.z - end * 0.02 };
      const spans = Math.abs(b.cx) < b.hx;
      const middle = { x: spans ? 0 : b.cx, y: b.cy, z: tip.z };
      assert.ok(on(tip) && on(middle), name + ' starts solid');
      dents.push(dent(p, 0));
      step();
      assert.ok(
        shapes().every((s) => s === ShapeType.Cuboid),
        name + ' scuff leaves the shape alone',
      );
      dents[0] = dent(p, 0.3);
      step();
      assert.ok(!on(tip), name + ' corner has moved in');
      if (spans) assert.ok(on(middle), name + ' middle has not');
      // The box's corner sits where the drawn metal does, give or take its folds.
      const push = { x: 0, y: 0, z: 0 };
      addDentPush(dents[0], p.x, p.y, p.z, push);
      limitPush(push);
      const points = v.colliders[k].shape.vertices;
      let gap = Infinity;
      for (let i = 0; i < points.length; i += 3)
        gap = Math.min(gap, Math.hypot(points[i] + b.cx - p.x - push.x, points[i + 2] + b.cz - p.z - push.z));
      assert.ok(gap < 0.11, `${name} is ${gap.toFixed(3)} m from the metal`);
      // Nothing grows past the undamaged body, however hard it is hit.
      const all = [0, 0.15, 0.3].flatMap((dz) => [
        dent({ x: p.x, y: p.y, z: p.z - end * dz }, 0.34),
        { ...dent({ x: p.x, y: p.y + 0.3, z: p.z - end * dz }, 0.34), nx: -side, nz: 0 },
      ]);
      dents.splice(0, 1, ...all);
      step();
      const edge = (axis, sign) =>
        Math.max(...boxes.map((c) => sign * (c['c' + axis] + sign * c['h' + axis])));
      boxes.forEach((c, i) => {
        const list = v.colliders[i].shape.vertices;
        for (let j = 0; list && j < list.length; j += 3) {
          assert.ok(Math.abs(list[j] + c.cx) < edge('x', Math.sign(list[j] + c.cx) || 1) + 1e-4, name);
          assert.ok(
            Math.abs(list[j + 2] + c.cz) < edge('z', Math.sign(list[j + 2] + c.cz) || 1) + 1e-4,
            name,
          );
          assert.ok(Math.abs(list[j + 1]) < c.hy + 1e-4, name + ' height');
        }
      });
      dents.length = 0;
      step();
      assert.ok(
        shapes().every((s) => s === ShapeType.Cuboid),
        name + ' goes back',
      );
      assert.ok(on(tip), name + ' is solid again');
      boxes.forEach((c, i) => assert.ok(Math.abs(v.colliders[i].shape.halfExtents.x - c.hx) < 1e-6));
      assert.equal(v.body.mass(), mass);
    }
  physics.free();
}
console.log(`${tunings.length} vehicles: all four corners move in with dents and go back after a repair.`);
