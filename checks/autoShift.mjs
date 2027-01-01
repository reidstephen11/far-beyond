// node_modules/.bin/vite-node checks/autoShift.mjs
// Automatic shift behaviour: modulating the throttle at crawl and technical speeds
// must not hunt between gears, while a launch still climbs the box, a floor-it
// still kicks down, and coasting still comes back to first. Manual mode holds.
import assert from 'node:assert/strict';
import { vehicles } from '../src/data/vehicles.ts';
import { createDrivetrainState, updateDrivetrain, gearLabel } from '../src/sim/vehicle/drivetrain.ts';

const STEP = 1 / 60;
const SECONDS = 6;
const HZ = 3;

function drive(t, d, { throttle, kmh, mode, seconds }) {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i++) {
    updateDrivetrain(t, d, { throttle, reverse: false, speed: kmh / 3.6, enginePower: 1, mode }, STEP);
  }
}

function hunt(t, range, kmh) {
  const d = createDrivetrainState();
  d.range = range;
  drive(t, d, { throttle: 0.4, kmh, seconds: 1.5 });
  let shifts = 0;
  let last = d.gear;
  const n = Math.round(SECONDS / STEP);
  for (let i = 0; i < n; i++) {
    const throttle = (i * STEP * HZ) % 1 < 0.5 ? 0.6 : 0.2;
    updateDrivetrain(t, d, { throttle, reverse: false, speed: kmh / 3.6, enginePower: 1 }, STEP);
    if (d.gear !== last) {
      shifts++;
      last = d.gear;
    }
  }
  return { shifts, gear: gearLabel(d) };
}

function launchGears(t, range) {
  const d = createDrivetrainState();
  d.range = range;
  const seen = [d.gear];
  let last = d.gear;
  const limit = t.ranges[range].topSpeedKmh * 0.85;
  for (let kmh = 0; kmh < limit; kmh += 0.15) {
    drive(t, d, { throttle: 1, kmh, seconds: 4 * STEP });
    if (d.gear !== last) {
      seen.push(d.gear);
      last = d.gear;
    }
  }
  return seen;
}

const garage = [
  'shortie',
  'perentie',
  'triton',
  'rodeo',
  'ranger',
  'sooty80',
  'willys',
  'rangie',
  'bronco',
  'bigbronco',
  'f150',
  'prado',
  'xlt',
];

let crawlShifts = 0;
let worst = 0;
for (const id of Object.keys(vehicles)) {
  const t = vehicles[id].tuning;
  for (const range of ['high', 'low']) {
    const max = range === 'high' ? 40 : 16;
    for (let kmh = 3; kmh <= max; kmh += 1) {
      const { shifts } = hunt(t, range, kmh);
      worst = Math.max(worst, shifts);
      if ((range === 'high' && kmh <= 12) || (range === 'low' && kmh <= 8)) crawlShifts += shifts;
      assert.ok(shifts <= 1, `${id} ${range} ${kmh} km/h hunted ${shifts} times`);
    }
  }
  const high = launchGears(t, 'high');
  const low = launchGears(t, 'low');
  assert.ok(high.length >= 2, `${id} high-range launch stayed in gear ${high[0] + 1}`);
  assert.ok(low.length >= 2, `${id} low-range launch stayed in gear ${low[0] + 1}`);
}

assert.equal(crawlShifts, 0, 'crawl-speed throttle modulation still changed gear');
console.log('throttle hunt: crawl shifts', crawlShifts, 'worst case', worst);

for (const id of garage) {
  const t = vehicles[id].tuning;
  let kicked = false;
  let kickNote = '';
  for (let kmh = 12; kmh <= 55 && !kicked; kmh += 1) {
    const d = createDrivetrainState();
    drive(t, d, { throttle: 0.4, kmh, seconds: 3 });
    if (d.gear < 1) continue;
    const before = d.gear;
    drive(t, d, { throttle: 1, kmh, seconds: 1.5 });
    if (d.gear < before) {
      kicked = true;
      kickNote = `${before + 1}→${d.gear + 1} at ${kmh} km/h`;
    }
  }
  assert.ok(kicked, `${id} never kicked down when the pedal was floored`);

  const coast = createDrivetrainState();
  for (let kmh = 0; kmh <= 70; kmh += 0.4) drive(t, coast, { throttle: 0.55, kmh, seconds: 3 * STEP });
  const top = coast.gear;
  for (let kmh = 70; kmh >= 4; kmh -= 0.5) drive(t, coast, { throttle: 0, kmh, seconds: 3 * STEP });
  drive(t, coast, { throttle: 0.15, kmh: 4, seconds: 2 });
  assert.equal(coast.gear, 0, `${id} coasted from gear ${top + 1} to ${coast.gear + 1}, not first`);

  const held = createDrivetrainState();
  held.gear = 2;
  for (let i = 0; i < 180; i++) {
    const throttle = i % 20 < 10 ? 0.6 : 0.2;
    updateDrivetrain(
      t,
      held,
      { throttle, reverse: false, speed: 12 / 3.6, enginePower: 1, mode: 'manual' },
      STEP,
    );
  }
  assert.equal(held.gear, 2, `${id} manual mode left the held gear`);
  console.log(id, 'kickdown', kickNote, 'coast', top + 1, '→ 1');
}

console.log('automatic shift hold, launch, kickdown, coast and manual hold checked');
