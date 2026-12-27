// node_modules/.bin/vite-node checks/peerCrash.mjs
// Running into another driver's truck is one crash. The truck is slowed over many steps, and each step
// used to count as a crash of its own, for the engine and the panels.
import assert from 'node:assert/strict';
import { vehicles } from '../src/data/vehicles.ts';
import { Groups, groups, loadRapier, Physics } from '../src/sim/physics.ts';
import { Vehicle } from '../src/sim/vehicle/vehicle.ts';
import { updateDamage } from '../src/sim/vehicle/damage.ts';
import { updateWear } from '../src/sim/vehicle/wear.ts';

const R = await loadRapier();
const DT = 1 / 60;

for (const id of Object.keys(vehicles)) {
  const physics = new Physics(R);
  physics.world.gravity = { x: 0, y: 0, z: 0 };
  const v = new Vehicle(id, physics, vehicles[id].tuning, { x: 0, y: 0, z: 0, headingDeg: 0 });
  // The other truck follows the network: a body that moves by itself and can't be pushed.
  const other = physics.world.createRigidBody(
    R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0.3, -5),
  );
  physics.world.createCollider(
    R.ColliderDesc.cuboid(0.9, 0.6, 2).setCollisionGroups(groups(Groups.DYNAMIC, 0xffff)),
    other,
  );
  v.softBodies.add(other.handle);
  /** Run into it, and give the engine damage and how many steps marked a panel. */
  const ram = (speed) => {
    v.body.setTranslation({ x: 0, y: 0, z: 0 }, true);
    v.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    v.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    v.body.setLinvel({ x: 0, y: 0, z: -speed }, true);
    let crashes = 0,
      dents = 0,
      touching = 0;
    for (let i = 0; i < 90; i++) {
      physics.step();
      v.postStep(DT);
      if (v.bodyContact.peer) touching++;
      if (updateDamage(v, DT).some((e) => e.part === 'engine')) crashes++;
      if (updateWear(v, DT)) dents++;
    }
    return { crashes, dents, touching };
  };
  const first = ram(8),
    again = ram(8);
  assert.ok(first.touching > 3, `${id}: only met for ${first.touching} steps`);
  assert.equal(first.crashes, 1, `${id}: one crash counted ${first.crashes} times`);
  assert.ok(first.dents <= 1, `${id}: one crash dented it ${first.dents} times`);
  assert.equal(again.crashes, 1, `${id}: a second crash counted ${again.crashes} times`);
  physics.free();
}

// Hit on a tyre, it must be shoved no harder than when hit on a panel.
for (const id of Object.keys(vehicles)) {
  const physics = new Physics(R);
  physics.world.gravity = { x: 0, y: 0, z: 0 };
  const v = new Vehicle(id, physics, vehicles[id].tuning, { x: 0, y: 0, z: 0, headingDeg: 0 });
  const wheel = v.colliders[v.tuning.bodyBoxes.length].translation();
  const side = Math.sign(wheel.x);
  // A low, narrow corner beside the front tyre, already just inside it.
  const other = physics.world.createRigidBody(
    R.RigidBodyDesc.kinematicPositionBased().setTranslation(wheel.x + side * 0.3, wheel.y - 0.25, wheel.z),
  );
  physics.world.createCollider(
    R.ColliderDesc.cuboid(0.25, 0.05, 0.05).setCollisionGroups(groups(Groups.DYNAMIC, 0xffff)),
    other,
  );
  v.softBodies.add(other.handle);
  let met = 0,
    most = 0,
    was = v.body.linvel();
  for (let i = 0; i < 20; i++) {
    const at = other.translation();
    other.setNextKinematicTranslation({ x: at.x - side * 0.1, y: at.y, z: at.z });
    physics.step();
    v.postStep(DT);
    if (v.bodyContact.peer) met++;
    const now = v.body.linvel();
    most = Math.max(most, Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z));
    was = now;
  }
  assert.ok(met > 0, `${id}: the tyre never met it`);
  assert.ok(most < 0.7, `${id}: hit on a tyre, it was thrown at ${most.toFixed(1)} m/s in one step`);
  physics.free();
}
console.log('peer crash check passed');
