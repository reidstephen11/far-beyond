// node_modules/.bin/vite-node checks/mechanicalSounds.mjs
// Which gear changes clunk, and when the suspension runs out of travel.
import assert from 'node:assert/strict';
import { gearChange, boxPitch } from '../src/audio/driveline.ts';
import { bottomOutLevel } from '../src/audio/mix.ts';
import { vehicles } from '../src/data/vehicles.ts';
import { SurfaceId } from '../src/data/surfaces.ts';
import { loadRapier, Physics } from '../src/sim/physics.ts';
import { Bottoming } from '../src/sim/vehicle/bottoming.ts';
import { createDrivetrainState, shiftGear, updateDrivetrain } from '../src/sim/vehicle/drivetrain.ts';
import { Vehicle } from '../src/sim/vehicle/vehicle.ts';
import { emptyInput } from '../src/sim/input/vehicleInput.ts';

const t = vehicles.bronco.tuning;
const listen = (d) => {
  let last = { gear: d.gear, neutral: d.neutral };
  return () => {
    const kind = gearChange(last, d, d.shiftTimer > 0);
    last = { gear: d.gear, neutral: d.neutral };
    return kind;
  };
};
// Automatic: up through the box, back down, then into reverse.
{
  const d = createDrivetrainState();
  const heard = [];
  const hear = listen(d);
  const run = (kmh, reverse, throttle) => {
    for (let i = 0; i < 90; i++) {
      updateDrivetrain(t, d, { throttle, reverse, speed: kmh / 3.6, enginePower: 1 }, 1 / 60);
      const kind = hear();
      if (kind) heard.push(kind);
    }
  };
  for (const kmh of [0, 30, 70]) run(kmh, false, 0.6);
  assert.ok(heard.length >= 1 && heard.every((k) => k === 'up'), heard.join());
  const ups = heard.length;
  run(3, false, 0.6);
  run(0, false, 0);
  assert.deepEqual(heard.slice(ups), Array(ups).fill('down'));
  run(0, true, 0.5);
  run(0, false, 0.5);
  assert.deepEqual(heard.slice(ups * 2), ['direction', 'direction']);
}
// Manual: every change through the gate, and nothing at either end.
{
  const d = createDrivetrainState();
  const hear = listen(d);
  const heard = [1, 1, 1, -1, -1, -1, -1, -1, 1].map((dir) => {
    shiftGear(t, d, dir);
    return hear();
  });
  assert.deepEqual(heard, ['up', 'up', null, 'down', 'down', 'neutral', 'direction', null, 'neutral']);
}
// A retry puts the truck back in first: silent.
assert.equal(gearChange({ gear: 2, neutral: false }, { gear: 0, neutral: false }, false), null);
assert.ok(boxPitch(vehicles.unimog.tuning.mass) < boxPitch(vehicles.willys.tuning.mass));

// Every truck set down gently is quiet; dropped 1.2 m it bottoms out, once.
const R = await loadRapier();
for (const { tuning } of Object.values(vehicles)) {
  const slams = (height) => {
    const physics = new Physics(R, {
      surfaceAt: () => SurfaceId.Dirt,
      waterSurfaceAt: () => null,
      heightAt: () => 0,
    });
    physics.addStaticBox({ x: 0, y: -1, z: 0, hx: 50, hy: 1, hz: 50, yaw: 0 }, SurfaceId.Dirt);
    const y = tuning.suspensionRestLength + tuning.wheelRadius - tuning.wheels[0].y + height;
    const v = new Vehicle('drop', physics, tuning, { x: 0, y, z: 0, headingDeg: 0 });
    const bottoming = new Bottoming();
    const heard = [];
    for (let i = 0; i < 150; i++) {
      v.step({ ...emptyInput(), handbrake: true }, 1 / 60);
      physics.step();
      v.postStep(1 / 60);
      const level = bottomOutLevel(bottoming.update(v, 1 / 60));
      if (level > 0) heard.push(level);
    }
    physics.free();
    return heard;
  };
  assert.deepEqual(slams(0), [], tuning.id + ' settling');
  const hard = slams(1.2);
  assert.equal(hard.length, 1, tuning.id + ' dropped: ' + hard);
  assert.ok(hard[0] > 0.6, tuning.id + ' ' + hard[0]);
}
console.log('Gear changes and suspension stops checked for', Object.keys(vehicles).length, 'trucks.');
