import assert from 'node:assert/strict';
import { TouchStick } from '../src/sim/input/touchStick.ts';
import { throttleBrakeFromStick } from '../src/data/touch.ts';

const stick = new TouchStick();
function push(x, y) {
  stick.move(x, y, 100);
  return throttleBrakeFromStick(stick.y, stick.x);
}

for (const side of [-1, 1]) {
  for (const [x, y] of [
    [71, -71],
    [80, -60],
    [120, -120],
  ]) {
    const drive = push(side * x, y);
    assert.ok(drive.throttle > 0.999999 && drive.brake === 0);
    assert.ok(Math.abs(stick.x - (side * x) / Math.hypot(x, y)) < 1e-10);
  }
  assert.deepEqual(push(side * 100, -10), { throttle: 0, brake: 0 });
  assert.deepEqual(push(side * 80, 60), { throttle: 0, brake: 1 });
  let previous = 0;
  for (let angle = 0; angle <= 90; angle++) {
    const a = (angle * Math.PI) / 180;
    for (const radius of [10, 25, 50, 75, 101]) {
      const x = side * radius * Math.cos(a);
      const y = radius * Math.sin(a);
      const { throttle } = push(x, -y);
      assert.deepEqual(push(x, y), { throttle: 0, brake: throttle });
    }
    const { throttle } = push(side * 101 * Math.cos(a), -101 * Math.sin(a));
    assert.ok(throttle >= previous - 1e-10);
    previous = throttle;
  }
}
assert.ok(push(35, -35).throttle < 0.25);
assert.equal(push(0, -100).throttle, 1);
assert.equal(push(0, 100).brake, 1);
assert.deepEqual(push(0, 0), { throttle: 0, brake: 0 });
