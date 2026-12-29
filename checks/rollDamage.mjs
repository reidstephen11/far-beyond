// node_modules/.bin/vite-node checks/rollDamage.mjs
// Rolls every vehicle on ground made of a mesh, as the tracks are, and checks that it is badly dented.
// A drop onto the wheels must leave no dent. OUT=file.json keeps the dents, to look at them on a model.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { vehicles } from '../src/data/vehicles.ts';
import { willysCanvas, willysFolded } from '../src/data/willys.ts';
import { wearTuning as W } from '../src/data/tools.ts';
import { loadRapier, Physics } from '../src/sim/physics.ts';
import { Vehicle } from '../src/sim/vehicle/vehicle.ts';
import { updateWear } from '../src/sim/vehicle/wear.ts';

const R = await loadRapier(),
  dt = 1 / 60,
  idle = { throttle: 0, brake: 0, steer: 0 };
function drop(tuning, { roll = 0, side = 0, height = 1, lean = 0 }) {
  const physics = new Physics(R);
  physics.world.createCollider(
    R.ColliderDesc.trimesh(
      new Float32Array([-60, 0, -60, 60, 0, -60, 60, 0, 60, -60, 0, 60]),
      new Uint32Array([0, 2, 1, 0, 3, 2]),
      R.TriMeshFlags.FIX_INTERNAL_EDGES,
    ).setFriction(0.8),
  );
  const v = new Vehicle('roll', physics, tuning, { x: 0, y: height, z: 0, headingDeg: 0 });
  v.body.setRotation({ x: 0, y: 0, z: Math.sin(lean / 2), w: Math.cos(lean / 2) }, true);
  v.body.setLinvel({ x: -side, y: 0, z: 0 }, true);
  v.body.setAngvel({ x: 0, y: 0, z: roll }, true);
  let most = 0;
  for (let i = 0; i < 300; i++) {
    v.step(idle, dt);
    physics.step();
    v.postStep(dt);
    updateWear(v, dt);
    most = Math.max(most, v.tiltDeg());
  }
  const dents = v.condition.dents.map((d) => ({ ...d }));
  physics.free();
  return { dents, most };
}

const kept = [];
const tunings = Object.entries(vehicles).map(([id, v]) => [id, v.tuning]);
tunings.push(['willys canvas', willysCanvas], ['willys folded', willysFolded]);
for (const [id, tuning] of tunings) {
  const wheels = drop(tuning, { height: 0.9 });
  assert.ok(wheels.most < 20, id + ' stayed upright');
  assert.ok(!wheels.dents.some((d) => d.depth), id + ' dented by landing on its wheels');
  const show = [];
  for (const [name, how] of [
    // Tipped just hard enough to go over, and rolled over and over.
    ['tipped', null],
    ['rolled', { roll: 6, side: 6, height: 1.6 }],
  ]) {
    let push = 0.8,
      result = drop(tuning, how ?? { lean: 1, roll: push, side: 1 });
    while (!how && result.most < 85 && push < 5)
      result = drop(tuning, { lean: 1, roll: (push += 0.6), side: 1 });
    const { dents, most } = result;
    const deep = dents.filter((d) => d.depth > W.lensDepth);
    const worst = Math.max(0, ...dents.map((d) => d.depth));
    show.push(`${name} ${most.toFixed(0)}°, ${deep.length} deep, worst ${worst.toFixed(2)} m`);
    assert.ok(most > 60, `${id} ${name} went over`);
    assert.ok(deep.length >= (name === 'rolled' ? 3 : 1), `${id} ${show.at(-1)}`);
    if (name === 'rolled') assert.ok(worst > 0.2, `${id} ${show.at(-1)}`);
    for (const d of dents) {
      assert.ok(
        Math.abs(Math.hypot(d.nx, d.ny, d.nz) - 1) < 1e-3 && d.depth <= W.dentMaxDepth && d.radius < 1.1,
      );
      assert.ok([d.x, d.y, d.z].every(Number.isFinite));
    }
    if (id in vehicles) kept.push({ id, name, dents });
  }
  console.log(id.padEnd(14), show.join(' · '));
}
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(kept));
