// node_modules/.bin/vite-node checks/autoShift.mjs
// Automatic gearbox: feathering the throttle at crawl and technical speeds should
// hold the gear, while a launch, cruise, braking and a deliberate kickdown still shift.
import assert from 'node:assert/strict';
import { vehicles } from '../src/data/vehicles.ts';
import { createDrivetrainState, shiftGear, updateDrivetrain } from '../src/sim/vehicle/drivetrain.ts';

const STEP = 1 / 60;
const FLEET = [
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

/** Shift counts from the old instant-throttle logic, same 20–60% 3 Hz sweep. */
const BEFORE = {
  shortie: { high: 56, low: 24 },
  perentie: { high: 27, low: 25 },
  triton: { high: 36, low: 29 },
  rodeo: { high: 37, low: 27 },
  ranger: { high: 29, low: 27 },
  sooty80: { high: 52, low: 39 },
  willys: { high: 5, low: 5 },
  rangie: { high: 37, low: 35 },
  bronco: { high: 34, low: 33 },
  bigbronco: { high: 48, low: 57 },
  f150: { high: 31, low: 21 },
  prado: { high: 32, low: 24 },
  xlt: { high: 46, low: 46 },
};

function osc(lo, hi, hz) {
  return (t) => lo + (hi - lo) * (0.5 + 0.5 * Math.sin(2 * Math.PI * hz * t));
}

function drive(t, d, { throttle, speed, reverse = false, mode, grade, crawl, seconds }) {
  const n = Math.round(seconds / STEP);
  let shifts = 0;
  let last = d.gear;
  for (let i = 0; i < n; i++) {
    const thr = typeof throttle === 'function' ? throttle(i * STEP) : throttle;
    updateDrivetrain(
      t,
      d,
      {
        throttle: thr,
        reverse,
        speed,
        enginePower: 1,
        mode,
        grade,
        crawl,
      },
      STEP,
    );
    if (d.gear !== last) {
      shifts++;
      last = d.gear;
    }
  }
  return shifts;
}

function huntSweep(id, range, hz = 3, seconds = 4) {
  const t = vehicles[id].tuning;
  const max = Math.min(t.ranges[range].topSpeedKmh * 0.85, range === 'high' ? 70 : 28);
  let shifts = 0;
  let worst = 0;
  const throttleAt = osc(0.2, 0.6, hz);
  for (let kmh = range === 'low' ? 2 : 6; kmh <= max; kmh += range === 'low' ? 1 : 2) {
    const d = createDrivetrainState();
    d.range = range;
    const speed = kmh / 3.6;
    drive(t, d, { throttle: 0.4, speed, seconds: 1.5 });
    const n = drive(t, d, { throttle: throttleAt, speed, seconds });
    shifts += n;
    worst = Math.max(worst, n);
  }
  return { shifts, worst };
}

console.log('Throttle 20–60% at 3 Hz, 4 s at each crawl/technical speed');
console.log('vehicle     range  before  after');
let beforeTotal = 0;
let afterTotal = 0;
for (const id of FLEET) {
  for (const range of ['high', 'low']) {
    const { shifts: after, worst } = huntSweep(id, range);
    const before = BEFORE[id][range];
    beforeTotal += before;
    afterTotal += after;
    console.log(id.padEnd(12), range.padEnd(5), String(before).padStart(6), String(after).padStart(6));
    assert.ok(
      after <= 2 && worst <= 1,
      `${id} ${range} still hunts: ${after} shifts (was ${before}) under 20–60% throttle`,
    );
    assert.ok(after < before || before <= 2, `${id} ${range} should hunt less than before`);
    const slow = huntSweep(id, range, 0.5, 8);
    assert.ok(
      slow.worst <= 1,
      `${id} ${range} hunts on slow 20–60% throttle: ${slow.worst} shifts at one speed`,
    );
  }
}
console.log('total shifts', beforeTotal, '->', afterTotal);
assert.ok(afterTotal <= 13, `fleet still hunting: ${afterTotal} shifts`);

for (const id of FLEET) {
  const t = vehicles[id].tuning;

  // Full-throttle launch: the box must still climb through the gears.
  {
    const d = createDrivetrainState();
    let kmh = 0;
    let ups = 0;
    let last = d.gear;
    for (let i = 0; i < 10 * 60; i++) {
      kmh += 9 * STEP * 3.6 * 0.32;
      updateDrivetrain(t, d, { throttle: 1, reverse: false, speed: kmh / 3.6, enginePower: 1 }, STEP);
      if (d.gear > last) ups++;
      last = d.gear;
    }
    assert.ok(d.gear >= 1, `${id} should upshift on a full-throttle launch`);
    assert.ok(ups >= 1, `${id} launch made no upshift`);
  }

  // Light-throttle cruise: once up, stay up.
  {
    const d = createDrivetrainState();
    const cruise = Math.min(72, t.ranges.high.topSpeedKmh * 0.62);
    drive(t, d, { throttle: 0.35, speed: cruise / 3.6, seconds: 6 });
    assert.ok(d.gear >= 1, `${id} should be above first at ${cruise.toFixed(0)} km/h cruise`);
    const held = d.gear;
    const extra = drive(t, d, { throttle: 0.35, speed: cruise / 3.6, seconds: 2 });
    assert.equal(extra, 0, `${id} hunted at a steady cruise`);
    assert.equal(d.gear, held);
  }

  // Hard braking from cruise: the box must come back down.
  {
    const d = createDrivetrainState();
    const cruise = Math.min(72, t.ranges.high.topSpeedKmh * 0.62);
    drive(t, d, { throttle: 0.4, speed: cruise / 3.6, seconds: 5 });
    const high = d.gear;
    assert.ok(high >= 1, `${id} cruise gear`);
    let kmh = cruise;
    let downs = 0;
    let last = d.gear;
    for (let i = 0; i < 5 * 60; i++) {
      kmh = Math.max(0, kmh - 28 * STEP * 3.6 * 0.22);
      updateDrivetrain(t, d, { throttle: 0, reverse: false, speed: kmh / 3.6, enginePower: 1 }, STEP);
      if (d.gear < last) downs++;
      last = d.gear;
    }
    assert.ok(downs >= 1, `${id} should downshift while braking`);
    assert.ok(d.gear < high, `${id} still in gear ${d.gear + 1} after braking from ${high + 1}`);
    assert.equal(d.gear, 0, `${id} should be back in first once stopped`);
  }

  // Kickdown: light-throttle cruise in a higher gear, then floor it.
  {
    const d = createDrivetrainState();
    const cruise = Math.min(68, t.ranges.high.topSpeedKmh * 0.58);
    drive(t, d, { throttle: 0.22, speed: cruise / 3.6, seconds: 6 });
    const before = d.gear;
    assert.ok(before >= 1, `${id} should be above first before kickdown`);
    drive(t, d, { throttle: 1, speed: cruise / 3.6, seconds: 1.1 });
    assert.ok(
      d.gear < before,
      `${id} should kick down from ${before + 1} when floored at ${cruise.toFixed(0)} km/h (now ${d.gear + 1})`,
    );
  }

  // Low range crawl: oscillating throttle around walking pace holds first.
  {
    const d = createDrivetrainState();
    d.range = 'low';
    drive(t, d, { throttle: 0.35, speed: 5 / 3.6, crawl: true, seconds: 1.2 });
    const shifts = drive(t, d, {
      throttle: osc(0.2, 0.6, 3),
      speed: 5 / 3.6,
      crawl: true,
      seconds: 4,
    });
    assert.equal(d.gear, 0, `${id} crawl should stay in first`);
    assert.equal(shifts, 0, `${id} crawl hunted`);
  }

  // Climb: hold a lower gear rather than upshifting at the flat-road point.
  {
    const d = createDrivetrainState();
    const kmh = 18;
    drive(t, d, { throttle: 0.55, speed: kmh / 3.6, grade: 0.32, seconds: 3 });
    const climbGear = d.gear;
    const flat = createDrivetrainState();
    drive(t, flat, { throttle: 0.55, speed: kmh / 3.6, seconds: 3 });
    assert.ok(climbGear <= flat.gear, `${id} climbed in a higher gear than on the flat`);
  }

  // Manual setting: the automatic must not change the gear the player holds.
  if (t.gearbox.kind === 'manual') {
    const d = createDrivetrainState();
    d.gear = 1;
    drive(t, d, { throttle: 1, speed: 40 / 3.6, mode: 'manual', seconds: 2 });
    assert.equal(d.gear, 1, `${id} manual mode shifted itself`);
    shiftGear(t, d, 1);
    assert.equal(d.gear, 2, `${id} manual shift`);
    drive(t, d, { throttle: 0.2, speed: 8 / 3.6, mode: 'manual', seconds: 2 });
    assert.equal(d.gear, 2, `${id} manual mode dropped a gear on its own`);
  } else {
    const d = createDrivetrainState();
    d.gear = 1;
    drive(t, d, { throttle: 1, speed: 40 / 3.6, mode: 'manual', seconds: 2 });
    assert.equal(d.gear, 1, `${id} held automatic shifted itself in manual mode`);
  }
}

console.log('Automatic shift hold, launch, cruise, braking, kickdown, crawl and manual passed.');
