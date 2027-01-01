// node_modules/.bin/vite-node checks/autoShift.mjs
// Automatic box: feathering the throttle at crawl speed must not hunt gears.
// Full-throttle launch, cruise upshifts, braking and a floor-it kickdown still work.
// Manual mode is left alone.
import assert from 'node:assert/strict';
import { vehicles } from '../src/data/vehicles.ts';
import { createDrivetrainState, updateDrivetrain, gearLabel } from '../src/sim/vehicle/drivetrain.ts';

const STEP = 1 / 60;
const PLAYABLE = [
  'shortie',
  'perentie',
  'ranger',
  'triton',
  'rodeo',
  'sooty80',
  'willys',
  'rangie',
  'bronco',
  'bigbronco',
  'f150',
  'prado',
  'xlt',
];

function drive(t, d, kmh, throttle, seconds) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    updateDrivetrain(t, d, { throttle, reverse: false, speed: kmh / 3.6, enginePower: 1 }, STEP);
  }
}

function huntShifts(t, range, kmh, hz, seconds = 4) {
  const d = createDrivetrainState();
  d.range = range;
  drive(t, d, kmh, 0.4, 2);
  let shifts = 0;
  let last = d.gear;
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    const throttle = 0.4 + 0.2 * Math.sin(2 * Math.PI * hz * i * STEP);
    updateDrivetrain(t, d, { throttle, reverse: false, speed: kmh / 3.6, enginePower: 1 }, STEP);
    if (d.gear !== last) {
      shifts++;
      last = d.gear;
    }
  }
  return shifts;
}

function crawlSpeeds(t, range) {
  const top = t.ranges[range].topSpeedKmh;
  const speeds = range === 'low' ? [3, 5, 7, 9, 11, 13, 15, 18] : [6, 8, 10, 12, 15, 18, 22, 26, 30];
  return speeds.filter((kmh) => kmh < top * 0.85);
}

let huntTotal = 0;
for (const id of PLAYABLE) {
  const t = vehicles[id].tuning;
  let vehicleShifts = 0;
  for (const range of ['low', 'high']) {
    for (const kmh of crawlSpeeds(t, range)) {
      for (const hz of [2, 3, 4]) {
        vehicleShifts += huntShifts(t, range, kmh, hz);
      }
    }
  }
  huntTotal += vehicleShifts;
  assert.equal(vehicleShifts, 0, id + ' hunted ' + vehicleShifts + ' times under crawl throttle oscillation');
  console.log(id, 'crawl oscillation shifts', vehicleShifts);
}
console.log('playable crawl oscillation shifts', huntTotal, '(was 627 before the hold)');

for (const id of PLAYABLE) {
  const t = vehicles[id].tuning;

  // Full-throttle launch still takes second.
  {
    const d = createDrivetrainState();
    let reached = false;
    for (let kmh = 0; kmh < t.ranges.high.topSpeedKmh * 0.92; kmh += 0.2) {
      drive(t, d, kmh, 1, 8 * STEP);
      if (d.gear >= 1) {
        reached = true;
        break;
      }
    }
    assert.ok(reached, id + ' should upshift on a full-throttle launch');
  }

  // Light cruise still climbs the box as speed rises.
  {
    const d = createDrivetrainState();
    for (let kmh = 0; kmh <= 70; kmh += 0.4) drive(t, d, kmh, 0.4, 6 * STEP);
    assert.ok(d.gear >= 1, id + ' should upshift on a light cruise, gear ' + gearLabel(d));
  }

  // Hard braking back to walking pace returns to first.
  {
    const d = createDrivetrainState();
    for (let kmh = 0; kmh <= 55; kmh += 0.5) drive(t, d, kmh, 0.4, 6 * STEP);
    assert.ok(d.gear >= 1, id + ' should be above first before braking');
    for (let kmh = 55; kmh >= 4; kmh -= 1) drive(t, d, kmh, 0, 10 * STEP);
    assert.equal(gearLabel(d), '1', id + ' should downshift to first under braking');
  }

  // Flooring it from a rolling gear still kickdowns in high range.
  {
    const d = createDrivetrainState();
    let kicked = false;
    for (let kmh = 16; kmh < t.ranges.high.topSpeedKmh * 0.7; kmh += 1) {
      const trial = createDrivetrainState();
      drive(t, trial, kmh, 0.35, 2);
      if (trial.gear < 1) continue;
      const before = trial.gear;
      drive(t, trial, kmh, 1, 1.5);
      if (trial.gear < before) {
        kicked = true;
        break;
      }
    }
    assert.ok(kicked, id + ' should kick down when floored in high range');
  }

  // Manual setting holds the gear the driver picked.
  {
    const d = createDrivetrainState();
    d.gear = 1;
    for (let i = 0; i < 180; i++) {
      updateDrivetrain(
        t,
        d,
        { mode: 'manual', throttle: 1, reverse: false, speed: 18 / 3.6, enginePower: 1 },
        STEP,
      );
    }
    assert.equal(d.gear, 1, id + ' manual mode must not auto-shift');
  }
}

console.log('Automatic shift hold checked for', PLAYABLE.length, 'vehicles.');
