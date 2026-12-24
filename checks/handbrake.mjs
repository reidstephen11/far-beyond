// node_modules/.bin/vite-node checks/handbrake.mjs
// The handbrake locks the rear wheels on the move and the tail comes round. How it feels is for Steve to judge.
import assert from 'node:assert/strict';
import { vehicles } from '../src/data/vehicles.ts';
import { SurfaceId as S } from '../src/data/surfaces.ts';
import { loadRapier, Physics } from '../src/sim/physics.ts';
import { Vehicle } from '../src/sim/vehicle/vehicle.ts';
import { emptyInput, SteeringSmoother } from '../src/sim/input/vehicleInput.ts';
import { ChurnMap } from '../src/sim/world/churn.ts';

const R = await loadRapier();
const dt = 1 / 60;

function run(id, surface, { mode = '4H', speed = 14, steer = 1, pull = 60, gas = 0 } = {}) {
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
  if (mode === '2H') {
    v.toggleRange();
    v.toggleRange();
  }
  assert.equal(v.transfer.mode, mode);
  input.handbrake = true;
  for (let i = 0; i < 90; i++) step();
  input.handbrake = false;
  v.body.setLinvel({ x: 0, y: 0, z: -speed }, true);
  let slip = 0,
    turned = 0,
    up = 1;
  for (let i = 0; i < 200; i++) {
    input.handbrake = i >= 27 && i < 27 + pull;
    input.steer = keys.update(i >= 12 && i < 27 + pull ? steer : 0, dt);
    input.throttle = gas;
    step();
    const f = v.forward(),
      vel = v.body.linvel(),
      travel = Math.hypot(vel.x, vel.z);
    turned += (v.body.angvel().y * dt * 180) / Math.PI;
    up = Math.min(up, v.up().y);
    if (travel < 2) continue;
    slip = Math.max(slip, Math.abs(Math.atan2(f.z * vel.x - f.x * vel.z, v.speed) * 180) / Math.PI);
    if (input.handbrake)
      for (const k of [2, 3]) assert.equal(v.wheels[k].turnRate, 0, id + ' rear wheels should lock');
  }
  physics.free();
  return { slip, turned: Math.abs(turned), up };
}

for (const [id, { tuning }] of Object.entries(vehicles))
  for (const mode of tuning.transfer === 'partTime' ? ['4H', '2H'] : ['4H'])
    for (const surface of [S.Dirt, S.Gravel]) {
      const name = id + ' ' + mode + ' surface ' + surface;
      const pulled = run(id, surface, { mode });
      const rolling = run(id, surface, { mode, pull: 0 });
      console.log(name, pulled.slip.toFixed(0) + '° slide,', pulled.turned.toFixed(0) + '° turned');
      assert.ok(pulled.slip > 14 && pulled.slip > rolling.slip + 8, name + ': the rear should step out');
      assert.ok(pulled.turned > 60, name + ': the truck should come round');
      assert.ok(pulled.up > 0.9, name + ': the truck should stay upright');
      const straight = run(id, surface, { mode, steer: 0 });
      assert.ok(straight.slip < 3, name + ': a straight pull should stay straight');
    }
