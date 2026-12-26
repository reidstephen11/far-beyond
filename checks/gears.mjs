import assert from 'node:assert/strict';
import { vehicles } from '../src/data/vehicles.ts';
import { createDrivetrainState, updateDrivetrain, gearLabel } from '../src/sim/vehicle/drivetrain.ts';
for (const id of [
  'shortie',
  'perentie',
  'ranger',
  'triton',
  'rodeo',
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
  const t = vehicles[id].tuning;
  for (const range of ['low', 'high']) {
    const d = createDrivetrainState();
    d.range = range;
    const tick = (kmh) =>
      updateDrivetrain(t, d, { throttle: 1, reverse: false, speed: kmh / 3.6, enginePower: 1 }, 1 / 60);
    const limit = t.ranges[range].topSpeedKmh;
    let shift;
    for (let speed = 0; speed < limit * 0.92; speed += 0.05) {
      tick(speed);
      if (d.gear === 1) {
        shift = speed;
        break;
      }
    }
    assert.ok(shift, id + ' should reach second before the speed limiter');
    for (let i = 0; i < 120; i++) {
      tick(shift);
      assert.equal(gearLabel(d), '2', 'no repeated changes at the shift speed');
    }
    for (let i = 0; i < 120; i++) tick(5);
    assert.equal(gearLabel(d), '1', 'back to first for crawling');
    console.log(id, range, 'second at', shift.toFixed(1), 'km/h');
  }
}
