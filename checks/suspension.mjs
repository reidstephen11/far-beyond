// node_modules/.bin/vite-node checks/suspension.mjs
import assert from 'node:assert/strict';
import { vehicles } from '../src/data/vehicles.ts';
import { willysCanvas, willysFolded } from '../src/data/willys.ts';
import { SurfaceId } from '../src/data/surfaces.ts';
import { loadRapier, Physics } from '../src/sim/physics.ts';
import { Vehicle } from '../src/sim/vehicle/vehicle.ts';
import { emptyInput } from '../src/sim/input/vehicleInput.ts';

const R = await loadRapier();
const hold = { ...emptyInput(), handbrake: true };
const tunings = [...Object.values(vehicles).map((v) => v.tuning), willysCanvas, willysFolded];
for (const t of tunings) {
  const physics = new Physics(R);
  const v = new Vehicle(t.id, physics, t, { x: 0, y: 1, z: 0, headingDeg: 0 });
  v.switchOff();
  // Hold each axle at a fixed tilt so we also measure the effect of the sway bars.
  // Do not advance the world or move the vehicle.
  v.wheels.forEach((wheel, i) => {
    wheel.contact = true;
    wheel.surface = SurfaceId.Rock;
    wheel.suspension = t.suspensionRestLength + (i % 2 ? 0.02 : -0.02);
  });
  function check(assisted) {
    for (let i = 0; i < 240; i++) v.step(hold, 1 / 60);
    const c = v.controller;
    const close = (value, expected) =>
      assert.ok(
        Math.abs(value - expected) < 1e-5,
        [t.id, v.difficulty, v.transfer.mode, value, expected].join(' '),
      );
    const extra = assisted ? t.crawling.extraDroop : 0;
    const spring = t.springStiffness / (1 + (extra * 4 * t.springStiffness) / 9.81);
    const damping = assisted ? t.crawling : t;
    for (let i = 0; i < 4; i++) {
      const bar = (i < 2 ? t.antiRoll.front : t.antiRoll.rear) * (assisted ? t.crawling.antiRollScale : 1);
      const shift = (bar * (i % 2 ? -0.04 : 0.04)) / (spring * t.mass);
      close(c.wheelSuspensionRestLength(i), t.suspensionRestLength + extra + shift);
      close(c.wheelMaxSuspensionTravel(i), t.suspensionTravel + extra);
      close(c.wheelSuspensionStiffness(i), spring);
      close(c.wheelSuspensionCompression(i), damping.damperCompression);
      close(c.wheelSuspensionRelaxation(i), damping.damperRelaxation);
    }
  }
  assert.equal(v.difficulty, 'assisted');
  check(false);
  assert.ok(v.toggleRange() && v.toggleDiff('front') && v.toggleDiff('rear'));
  check(true);
  v.difficulty = 'realistic';
  check(false);
  assert.equal(v.transfer.mode, '4L');
  assert.equal(v.drivetrain.range, 'low');
  assert.deepEqual(v.differentials, { front: true, rear: true });
  v.difficulty = 'assisted';
  check(true);
  physics.free();
}
console.log('Stationary suspension checks passed for', tunings.length, 'vehicle configurations.');
