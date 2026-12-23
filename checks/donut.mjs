// node_modules/.bin/vite-node checks/donut.mjs
// Tyre behaviour on a flat pad: full lock and full throttle in 2H. How it feels is for Steve to judge.
import assert from 'node:assert/strict';
import { vehicles } from '../src/data/vehicles.ts';
import { SurfaceId as S } from '../src/data/surfaces.ts';
import { loadRapier, Physics } from '../src/sim/physics.ts';
import { Vehicle } from '../src/sim/vehicle/vehicle.ts';
import { emptyInput, SteeringSmoother } from '../src/sim/input/vehicleInput.ts';
import { ChurnMap } from '../src/sim/world/churn.ts';

const R = await loadRapier();
const dt = 1 / 60;

function donut(
  id,
  surface,
  { mode = '2H', steer = 1, seconds = 6, speed = 0, after = 'lift', gas = 1 } = {},
) {
  const physics = new Physics(R, { surfaceAt: () => surface, waterSurfaceAt: () => null, heightAt: () => 0 });
  physics.addStaticBox({ x: 0, y: -1, z: 0, hx: 300, hy: 1, hz: 300, yaw: 0 }, surface);
  const v = new Vehicle(
    'pad',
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
  if (speed) v.body.setLinvel({ x: 0, y: 0, z: -speed }, true);
  const powered = seconds * 60;
  let up = 1,
    peak = 0,
    turned = 0,
    kmh = 0;
  for (let i = 0; i < powered + 150; i++) {
    const on = i < powered;
    input.throttle = on ? gas : 0;
    input.brake = !on && after === 'brake' ? 1 : 0;
    input.steer = keys.update(on ? steer : after === 'counter' ? -steer : 0, dt);
    step();
    up = Math.min(up, v.up().y);
    if (!on) continue;
    const f = v.forward(),
      vel = v.body.linvel(),
      travel = Math.hypot(vel.x, vel.z);
    // The angle between the truck and its direction of travel.
    if (travel > 1)
      peak = Math.max(peak, Math.abs(Math.atan2(f.z * vel.x - f.x * vel.z, v.speed) * 180) / Math.PI);
    turned += (v.body.angvel().y * dt) / (2 * Math.PI);
    if (i >= powered / 2) kmh += (travel * 3.6) / (powered / 2);
  }
  const p = v.body.translation();
  const end = [p.x, p.y, p.z];
  physics.free();
  return { peak, turns: Math.abs(turned), kmh, up, end };
}

// `print` writes the four-wheel-drive runs, to compare two versions of the game.
if (process.argv.includes('print')) {
  for (const [id, { tuning }] of Object.entries(vehicles))
    for (const mode of tuning.transfer === 'fullTime' ? ['4H'] : ['4H', '4L'])
      for (const surface of [S.Dirt, S.Mud, S.Rock])
        console.log(id, mode, surface, JSON.stringify(donut(id, surface, { mode, seconds: 4, speed: 3 })));
} else {
  for (const [id, { tuning }] of Object.entries(vehicles)) {
    if (tuning.transfer !== 'partTime') continue;
    for (const surface of [S.Dirt, S.Clay, S.Gravel, S.Grass]) {
      for (const after of ['lift', 'brake', 'counter']) {
        const r = donut(id, surface, { after });
        const name = id + ' surface ' + surface + ' ' + after;
        if (after === 'lift')
          console.log(name, r.peak.toFixed(0) + '°', r.turns.toFixed(1), 'turns', r.kmh.toFixed(0), 'km/h');
        assert.ok(r.peak > 25, name + ': the rear should step out');
        assert.ok(r.turns > 0.7 && r.kmh < 25, name + ': the truck should spin in a tight circle');
        assert.ok(r.up > 0.9, name + ': the truck should stay upright');
      }
      const straight = donut(id, surface, { steer: 0, seconds: 3 });
      assert.ok(straight.peak < 3, id + ' should pull away straight');
    }
    // An ordinary bend under power must not bring the tail round.
    for (const speed of [0, 6, 10]) {
      const name = id + ' from ' + speed + ' m/s';
      const half = donut(id, S.Dirt, { speed, steer: 0.5, seconds: 3 });
      assert.ok(half.peak < 20, name + ' at half lock: ' + half.peak);
      const easy = donut(id, S.Dirt, { speed, gas: 0.7, seconds: 3 });
      assert.ok(easy.peak < 25, name + ' at part throttle: ' + easy.peak);
    }
    assert.ok(donut(id, S.Dirt, { mode: '4H' }).peak < 25, id + ' should stay planted in 4H');
  }
  assert.ok(donut('gq', S.Rock).peak < 25, 'rock should keep its grip');
}
