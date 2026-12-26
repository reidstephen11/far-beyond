// node_modules/.bin/vite-node checks/powerslide.mjs
import assert from 'node:assert/strict';
import { vehicles } from '../src/data/vehicles.ts';
import { SurfaceId as S } from '../src/data/surfaces.ts';
import { loadRapier, Physics } from '../src/sim/physics.ts';
import { Vehicle } from '../src/sim/vehicle/vehicle.ts';
import { emptyInput, SteeringSmoother } from '../src/sim/input/vehicleInput.ts';
import { ChurnMap } from '../src/sim/world/churn.ts';

const R = await loadRapier();
const dt = 1 / 60;

// Repeat the same bend on level ground. Measure the angle between the truck
// and its direction of travel, so steering in a tighter circle cannot pass.
function run(surface, { id = 'shortie', gas = 1, mode = '4H', speed = 8, steer = 0.55, flick = false } = {}) {
  const physics = new Physics(R, { surfaceAt: () => surface, waterSurfaceAt: () => null, heightAt: () => 0 });
  physics.addStaticBox({ x: 0, y: -1, z: 0, hx: 100, hy: 1, hz: 100, yaw: 0 }, surface);
  const v = new Vehicle(
    'turn',
    physics,
    vehicles[id].tuning,
    { x: 0, y: 0.74, z: 0, headingDeg: 0 },
    { wetness: 0.25, waterLevelOffset: 0, churn: new ChurnMap() },
  );
  const rates = v.tuning.steering;
  const keys = new SteeringSmoother(rates.keyboardRiseRate, rates.keyboardReturnRate);
  const input = emptyInput();
  function step() {
    v.step(input, dt);
    physics.step();
    v.postStep(dt);
  }
  if (mode !== '4H') v.toggleRange();
  if (mode === '2H') v.toggleRange();
  assert.equal(v.transfer.mode, mode);
  input.handbrake = true;
  for (let i = 0; i < 90; i++) step();
  input.handbrake = false;
  v.body.setLinvel({ x: 0, y: 0, z: -speed }, true);
  const release = flick ? 110 : 72;
  let right = 0,
    left = 0,
    slide = 0,
    spin = 0,
    frontSpin = 0,
    angle = 0,
    extra = 0;
  for (let i = 0; i < release + 100; i++) {
    input.throttle = i < release ? gas : 0;
    input.steer = keys.update(i < 12 || i >= release ? 0 : flick && i >= 46 ? -steer : steer, dt);
    step();
    const f = v.forward(),
      vel = v.body.linvel();
    const side = -f.z * vel.x + f.x * vel.z;
    angle = (Math.atan2(-side, v.speed) * 180) / Math.PI;
    assert.ok(v.up().y > 0.9, id + ' tipped while sliding or catching the slide');
    if (v.speed > 2) {
      right = Math.max(right, angle);
      left = Math.min(left, angle);
    }
    const [a, b, c, d] = v.wheels;
    slide = Math.max(slide, (c.slide + d.slide) / 2);
    spin = Math.max(spin, (c.spin + d.spin) / 2);
    frontSpin = Math.max(frontSpin, a.spin, b.spin);
    if (i === release - 1) extra = c.rotation - v.controller.wheelRotation(2);
  }
  const yaw = Math.abs(v.body.angvel().y);
  physics.free();
  return { right, left, slide, spin, frontSpin, extra, angle, yaw };
}

for (const id of [
  'shortie',
  'perentie',
  'triton',
  'rodeo',
  'ranger',
  'gq',
  'jeep',
  'sooty80',
  'willys',
  'rangie',
  'bronco',
  'bigbronco',
  'f150',
  'prado',
  'xlt',
]) {
  const dirt = run(S.Dirt, { id });
  const mud = run(S.Mud, { id });
  for (const result of [dirt, mud]) {
    assert.ok(result.right > 6 && result.slide > 1.8, id + ' should step out under power');
    assert.ok(result.spin > 0.3 && result.extra > 2, id + ' rear wheel should turn faster than it rolls');
    assert.ok(Math.abs(result.angle) < 5 && result.yaw < 0.1, id + ' should settle after lifting');
  }
  console.log(id, 'peak drift in degrees', 'dirt', dirt.right.toFixed(1), 'mud', mud.right.toFixed(1));
}
for (const surface of [S.Dirt, S.Mud]) {
  const swing = run(surface, { steer: 1, flick: true });
  assert.ok(swing.right > 6 && swing.left < -6, 'opposite lock should swap the slide to the other side');
  assert.ok(Math.abs(swing.angle) < 4 && swing.yaw < 0.1, 'the slide should be catchable');
  assert.ok(run(surface, { gas: 0.45 }).slide < 0.8, 'light throttle should hold the line');
  assert.ok(run(surface, { steer: 0 }).slide < 0.2, 'straight acceleration should not kick the tail out');
  assert.ok(run(surface, { mode: '4L', speed: 4 }).slide < 0.6, 'keep low range planted');
}
const two = run(S.Dirt, { mode: '2H' });
assert.equal(two.frontSpin, 0);
assert.ok(two.right > run(S.Dirt).right + 1, 'rear drive should break loose more readily');
assert.ok(run(S.Rock).slide < 0.8, 'rock should keep its grip');
