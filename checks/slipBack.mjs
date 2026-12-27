// node_modules/.bin/vite-node checks/slipBack.mjs
// Which way each wheel turns when a truck slides against its gear, in every truck.
import assert from 'node:assert/strict';
import { vehicles } from '../src/data/vehicles.ts';
import { SurfaceId as S } from '../src/data/surfaces.ts';
import { loadRapier, Physics } from '../src/sim/physics.ts';
import { Vehicle } from '../src/sim/vehicle/vehicle.ts';
import { frontDriven } from '../src/sim/vehicle/transferCase.ts';
import { emptyInput } from '../src/sim/input/vehicleInput.ts';
import { ChurnMap } from '../src/sim/world/churn.ts';

const R = await loadRapier();
const dt = 1 / 60;

/** Muddy ground tilted by `slope` degrees, nose up (nose down when negative). `drive` is the pedal, -1 to 1. */
function slide(
  id,
  {
    slope,
    mode,
    drive,
    speed = 0,
    handbrake = false,
    crawl = false,
    gearbox = 'automatic',
    broken,
    lock = false,
  },
) {
  const physics = new Physics(R, { surfaceAt: () => S.Mud, waterSurfaceAt: () => null, heightAt: () => 0 });
  physics.addStaticBox({ x: 0, y: -1, z: 0, hx: 400, hy: 1, hz: 400, yaw: 0 }, S.Mud);
  const v = new Vehicle(
    'slope',
    physics,
    vehicles[id].tuning,
    { x: 0, y: 0.74, z: 0, headingDeg: 0 },
    { wetness: 0.25, waterLevelOffset: 0, churn: new ChurnMap() },
  );
  const input = emptyInput();
  const step = () => {
    v.step(input, dt);
    physics.step();
    v.postStep(dt);
  };
  v.setGearboxMode(gearbox);
  if (mode !== '4H') v.toggleRange();
  if (mode === '2H') v.toggleRange();
  assert.equal(v.transfer.mode, mode);
  input.handbrake = true;
  for (let i = 0; i < 90; i++) step();
  const a = (slope * Math.PI) / 180;
  physics.world.gravity = { x: 0, y: -9.81 * Math.cos(a), z: 9.81 * Math.sin(a) };
  if (speed) v.body.setLinvel({ x: 0, y: 0, z: -speed }, true);
  v.precisionCrawl = crawl;
  if (broken !== undefined) v.brokenDrive[broken] = true;
  if (lock) v.differentials.front = v.differentials.rear = true;
  input.handbrake = handbrake;
  input.throttle = Math.max(0, drive);
  input.brake = Math.max(0, -drive);
  const steps = [];
  for (let i = 0; i < 180; i++) {
    step();
    steps.push({
      speed: v.speed,
      brake: v.brake,
      four: frontDriven(v.tuning, v.transfer),
      tread: v.wheels.map((w) => w.turnRate * v.tuning.wheelRadius),
      spin: v.wheels.map((w) => w.spin),
      grounded: v.wheels.map((w) => w.contact),
    });
  }
  physics.free();
  return steps;
}

/**
 * Slipping by `way` (-1 back, 1 forward): driven wheels turn against it, the others roll with it.
 * In 4WD or on a light throttle the ground can drag driven wheels round, but never lock them.
 */
function check(name, steps, way, light = false) {
  // Much faster than this, a light throttle can't keep the wheels turning against the ground.
  const slipping = steps.slice(45).filter((s) => s.speed * way > 0.3 && s.speed * way < 4);
  assert.ok(
    slipping.length > 10 && slipping.some((s) => s.speed * way > 2),
    `${name}: should slip fast, ${slipping.length} steps, ${steps.at(-1).speed}`,
  );
  for (const s of slipping)
    for (let i = 0; i < 4; i++) {
      if (!s.grounded[i]) continue;
      const about = name + ', wheel ' + i + ' at ' + s.speed.toFixed(2) + ': ' + s.tread[i].toFixed(2);
      if ((i > 1 || s.four) && (light || s.four))
        assert.ok(s.tread[i] !== 0 && (s.tread[i] - s.speed) * way < 0.35, about + ' should not lock');
      else if (i > 1 || s.four) assert.ok(s.tread[i] * way < 0, about + ' should drive against the slip');
      else
        assert.ok(Math.abs(s.tread[i] - s.speed) < 0.35 + 0.05 * Math.abs(s.speed), about + ' should roll');
    }
}

for (const [id, { tuning }] of Object.entries(vehicles)) {
  for (const mode of tuning.transfer === 'partTime' ? ['2H', '4H', '4L'] : ['4H', '4L']) {
    const slope = mode === '2H' ? 36 : 45;
    for (const drive of [1, 0.4])
      check(`${id} ${mode} gas ${drive}`, slide(id, { slope, mode, drive }), -1, drive < 1);
    check(`${id} ${mode} manual`, slide(id, { slope, mode, drive: 1, gearbox: 'manual' }), -1);
    check(`${id} ${mode} reverse`, slide(id, { slope: -slope, mode, drive: -1 }), 1);
    check(`${id} ${mode} crawl`, slide(id, { slope, mode, drive: 1, crawl: true }), -1);
    // The brake pedal slows a fast slip, and only then selects reverse.
    const braked = slide(id, { slope: 8, mode, drive: -1, speed: -4 });
    assert.ok(braked[5].brake === 1 && braked.some((s) => s.speed > -0.6), `${id} ${mode}: brake a slip`);
    // The handbrake holds the rear wheels still at any speed.
    for (const s of slide(id, { slope, mode, drive: 0, handbrake: true }))
      assert.ok(s.tread[2] === 0 && s.tread[3] === 0, `${id} ${mode}: handbrake`);
    // Pulling up from speed, locked tyres stay locked until the truck stops.
    const stop = slide(id, { slope: 0, mode, drive: -1, speed: 5 });
    const locked = stop.findIndex((s) => s.speed < 2);
    for (const s of stop.slice(locked).filter((s) => s.speed > 0.6))
      assert.ok(s.brake === 1 && s.tread[0] === 0, `${id} ${mode}: wheels rolled under full brakes`);
  }
  console.log(id, 'ok');
}

// A wheel with a broken shaft only ever rolls, whatever the diffs do. With its diff open the wheel
// across from it gets no drive either. The rest still spin.
function broken(id, { wheel, lock, drive, crawl, mode, slope }) {
  const mate = wheel ^ 1;
  const steps = slide(id, { slope, mode, drive, crawl, broken: wheel, lock });
  const idle = lock ? [wheel] : [wheel, mate];
  const name = `${id} ${mode} shaft ${wheel} broken${lock ? ', locked' : ''}${crawl ? ', crawl' : ''}`;
  let spun = 0;
  for (const s of steps.slice(30)) {
    for (const k of idle) {
      if (!s.grounded[k]) continue;
      const about = `${name}, wheel ${k} at ${s.speed.toFixed(2)}: ${s.tread[k].toFixed(2)}`;
      assert.ok(Math.abs(s.tread[k] - s.speed) < 0.35 + 0.08 * Math.abs(s.speed), about + ' should roll');
      assert.ok(s.spin[k] < 0.01, about + ' should throw no mud');
    }
    for (let k = 0; k < 4; k++) if (!idle.includes(k)) spun = Math.max(spun, s.tread[k] - s.speed);
  }
  return spun;
}
for (const id of Object.keys(vehicles)) {
  let spun = 0;
  for (const slope of [0, 20])
    for (const wheel of [0, 1, 2, 3])
      for (const lock of [false, true])
        for (const crawl of [false, true])
          spun = Math.max(spun, broken(id, { wheel, lock, crawl, slope, drive: 1, mode: '4H' }));
  assert.ok(spun > 1, id + ': the driven wheels should spin');
  console.log(id, 'broken shafts ok');
}
