import assert from 'node:assert/strict';
import { vehicles } from '../src/data/vehicles.ts';
import { createDrivetrainState, updateDrivetrain } from '../src/sim/vehicle/drivetrain.ts';
import { SurfaceId as S } from '../src/data/surfaces.ts';
import { loadRapier, Physics } from '../src/sim/physics.ts';
import { Vehicle } from '../src/sim/vehicle/vehicle.ts';
import { emptyInput } from '../src/sim/input/vehicleInput.ts';
import { updateDamage } from '../src/sim/vehicle/damage.ts';
import { ChurnMap } from '../src/sim/world/churn.ts';

function bench(
  t,
  { mode = 'automatic', gear = 0, range = 'low', throttle = 1, traction = 1800, seconds = 6 } = {},
) {
  const d = createDrivetrainState();
  Object.assign(d, { range, gear, clutch: 0 });
  let peak = 0,
    fuel = 0;
  for (let i = 0; i < 60 * seconds; i++) {
    updateDrivetrain(t, d, { mode, throttle, reverse: gear < 0, speed: 0, traction, enginePower: 1 }, 1 / 60);
    peak = Math.max(peak, d.rpm);
    fuel += d.fuelRate / 60;
  }
  return { ...d, peak, fuel };
}
for (const [id, { tuning: t }] of Object.entries(vehicles)) {
  for (const mode of ['automatic', 'manual']) {
    const free = bench(t, { mode, traction: 0 });
    const held = bench(t, { mode, traction: Infinity });
    const reverse = bench(t, { mode, gear: -1, traction: 0 });
    for (const d of [free, reverse]) {
      assert.ok(
        d.rpm > t.engine.redlineRpm * 0.96 && d.peak < t.engine.redlineRpm * 1.04 && d.wheelSlip > 0,
        id + ' ' + mode + ' ' + d.rpm,
      );
    }
    assert.equal(held.wheelSlip, 0);
    assert.ok(held.rpm < free.rpm, id);
  }
}

const R = await loadRapier();
const dt = 1 / 60;
function bog(id, mode, range, gear, gas, surface = S.Mud) {
  const physics = new Physics(R, { surfaceAt: () => surface, waterSurfaceAt: () => null, heightAt: () => 0 });
  physics.addStaticBox({ x: 0, y: -1, z: 0, hx: 100, hy: 1, hz: 100, yaw: 0 }, surface);
  const v = new Vehicle(
    'bog',
    physics,
    vehicles[id].tuning,
    { x: 0, y: 0.74, z: 0, headingDeg: 0 },
    { wetness: 0.25, waterLevelOffset: 0, churn: new ChurnMap() },
  );
  const input = emptyInput();
  function step() {
    v.step(input, dt);
    physics.step();
    v.postStep(dt);
  }
  input.handbrake = true;
  for (let i = 0; i < 90; i++) step();
  // Hold the chassis still without applying the wheel brakes.
  v.body.setEnabledTranslations(false, true, false, true);
  v.body.lockRotations(true, true);
  input.handbrake = false;
  v.setGearboxMode(mode);
  if (range === 'low') v.toggleRange();
  v.drivetrain.gear = gear;
  input.throttle = gas;
  let fuel = 0;
  for (let i = 0; i < 360; i++) {
    step();
    updateDamage(v, dt);
    fuel += v.drivetrain.fuelRate * dt;
  }
  const { rpm, wheelSlip } = v.drivetrain;
  console.log(
    id,
    mode,
    range,
    gear,
    gas,
    Math.round(rpm),
    wheelSlip.toFixed(1),
    fuel.toFixed(4),
    v.speed.toFixed(1),
    v.wheels.map((w) => w.spin.toFixed(1)),
  );
  assert.ok(Math.abs(v.speed) < 0.01);
  for (const w of v.wheels) {
    assert.ok(Math.abs(w.turnRate * v.tuning.wheelRadius - w.treadSlip) < 0.05);
    assert.ok(Math.abs(w.treadSlip - wheelSlip) < 0.05);
  }
  if (id === 'jeep' && mode === 'manual' && range === 'low' && gas === 1) {
    const wheelRpm = (v.wheels[2].turnRate * 30) / Math.PI;
    assert.ok(Math.abs(wheelRpm - 136) < 3);
  }
  const heat = v.condition.engineHeat;
  const spin = v.wheels[2].spin;
  input.throttle = 0;
  for (let i = 0; i < 120; i++) step();
  assert.equal(v.drivetrain.wheelSlip, 0);
  assert.ok(v.wheels.every((w) => w.treadSlip === 0));
  assert.ok(v.drivetrain.rpm < v.tuning.engine.redlineRpm * 0.6);
  physics.free();
  return { rpm, wheelSlip, fuel, heat, spin };
}
for (const id of ['shortie', 'jeep', 'perentie', 'willys']) {
  for (const mode of ['automatic', 'manual']) {
    const t = vehicles[id].tuning;
    const flat = bog(id, mode, 'low', 0, 1);
    const gentle = bog(id, mode, 'low', 0, 0.35);
    assert.ok(flat.rpm > t.engine.redlineRpm * 0.96 && flat.wheelSlip > 0);
    assert.ok(gentle.rpm < flat.rpm * 0.8 && gentle.fuel < flat.fuel && gentle.heat < flat.heat);
    if (mode === 'manual') {
      const tall = bog(id, mode, 'high', t.gearbox.ratios.length - 1, 1);
      assert.ok(tall.rpm < flat.rpm * 0.7);
      if (id === 'jeep') assert.ok(tall.wheelSlip === 0 && tall.spin < 0.01);
    }
  }
}
