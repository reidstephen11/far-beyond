// node_modules/.bin/vite-node checks/jack.mjs
// Holding UPRIGHT next to a bank must set the truck down clear of it, not inside it.
import assert from 'node:assert/strict';
import { vehicles } from '../src/data/vehicles.ts';
import { SurfaceId } from '../src/data/surfaces.ts';
import { loadRapier, Physics } from '../src/sim/physics.ts';
import { Vehicle } from '../src/sim/vehicle/vehicle.ts';
import { Jack, bodyBlockedIn } from '../src/sim/tools/jack.ts';

const R = await loadRapier();
const DT = 1 / 60;
const flat = () => 0;

for (const id of Object.keys(vehicles)) {
  const physics = new Physics(R);
  // Level ground, and a bank 1.6 m to the left of the truck, along its length.
  physics.addStaticBox({ x: 0, y: -0.5, z: 0, hx: 30, hy: 0.5, hz: 30, yaw: 0 }, SurfaceId.Dirt);
  physics.addStaticBox({ x: -3.1, y: 2, z: 0, hx: 1.5, hy: 2, hz: 6, yaw: 0 }, SurfaceId.Rock);
  const v = new Vehicle(id, physics, vehicles[id].tuning, { x: 0, y: 1.2, z: 0, headingDeg: 0 });
  // On its side, roof towards the bank (-x).
  const roll = (110 * Math.PI) / 180;
  v.body.setRotation({ x: 0, y: 0, z: Math.sin(roll / 2), w: Math.cos(roll / 2) }, true);
  const jack = new Jack();
  const blocked = bodyBlockedIn(physics.world, R, v);
  let t = 0;
  for (; t < 8 && jack.state !== 'righting'; t += DT) {
    jack.step(v, t > 3, DT, R, flat, blocked);
    physics.step();
    v.postStep(DT);
  }
  if (jack.state !== 'righting' && v.tiltDeg() < 30) {
    // Some trucks (the Unimog) fall back onto their wheels from this lean: nothing to right.
    console.log(`${id}: fell back onto its wheels by itself`);
    continue;
  }
  assert.equal(jack.state, 'righting', `${id}: the jack never started`);
  for (let i = 0; i < 200 && jack.state === 'righting'; i++) {
    jack.step(v, false, DT, R, flat, blocked);
    physics.step();
    v.postStep(DT);
  }
  assert.equal(jack.state, 'idle', `${id}: righting never finished`);
  assert.equal(blocked(v.body.translation(), v.body.rotation()), false, `${id}: set down inside the bank`);
  for (let i = 0; i < 180; i++) {
    physics.step();
    v.postStep(DT);
  }
  assert.ok(v.tiltDeg() < 15, `${id}: still tipped ${v.tiltDeg().toFixed(0)}°`);
  console.log(`${id}: set down clear of the bank, at x ${v.body.translation().x.toFixed(2)}`);
}
// In a rocky gully the only level ground can be under a rock. It must go to the clear spot
// beside it, though that is less level, not be lifted into the rock and dropped.
{
  const id = Object.keys(vehicles)[0];
  const physics = new Physics(R);
  // The physics floor is flat; `sloped` is what the jack is told the ground does.
  physics.addStaticBox({ x: 0, y: -0.5, z: 0, hx: 30, hy: 0.5, hz: 30, yaw: 0 }, SurfaceId.Dirt);
  physics.addStaticBox({ x: -3.6, y: 4, z: 0, hx: 1.5, hy: 4, hz: 12, yaw: 0 }, SurfaceId.Rock);
  const sloped = (x) => (x < -2 ? 0 : 0.45 * (x + 2));
  const v = new Vehicle(id, physics, vehicles[id].tuning, { x: 0, y: 1.2, z: 0, headingDeg: 0 });
  const roll = (110 * Math.PI) / 180;
  v.body.setRotation({ x: 0, y: 0, z: Math.sin(roll / 2), w: Math.cos(roll / 2) }, true);
  const jack = new Jack();
  const blocked = bodyBlockedIn(physics.world, R, v);
  for (let t = 0; t < 12 && !(t > 8 && jack.state === 'idle'); t += DT) {
    jack.step(v, t > 3, DT, R, sloped, blocked);
    if (jack.state === 'righting') jack.started = true;
    physics.step();
    v.postStep(DT);
    if (jack.started && jack.state === 'idle') break;
  }
  const p = v.body.translation();
  assert.ok(jack.started, 'gully: the jack never started');
  assert.equal(blocked(p, v.body.rotation()), false, 'gully: set down inside the rock');
  assert.ok(p.y < 2.5, `gully: set down ${p.y.toFixed(1)} m up`);
  console.log(`${id}: set down beside the rock in a gully, at x ${p.x.toFixed(2)}, y ${p.y.toFixed(2)}`);
}
console.log('jack check passed');
