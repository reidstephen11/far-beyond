import assert from 'node:assert/strict';
import { climbingLine } from '../glasshouse/lines.js';
import { guide } from '../glasshouse/guide.js';
import { line } from '../glasshouse/route.js';

globalThis.document = {
  createElement: () => ({}),
  getElementById: () => ({ after() {} }),
};
const hints = guide();
for (const [s, b, side, offset] of [
  [202.79, 1, 'right', 1],
  [419.13, 2, 'left', -1],
]) {
  const truck = { s, x: line(s, b), yaw: 0 };
  assert.ok(hints.mission(truck).includes('Keep ' + side));
  assert.match(hints.approachTip(truck), /reverse a truck length/);
  assert.equal(hints.approachTip({ ...truck, yaw: Math.PI }), undefined);
  assert.equal(hints.approachTip({ ...truck, x: line(s, b - 1) }), undefined);
  assert.ok(climbingLine(s, b).offset(s) * offset > 1);
  assert.equal(climbingLine(s + 5, b), undefined);
  assert.equal(climbingLine(s - 16, b), undefined);
}
console.log('Both uphill lines, adjacent branches, descent and exits passed.');
