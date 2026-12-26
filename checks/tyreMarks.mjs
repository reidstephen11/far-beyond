// Run via vite-node. A flat tyre mark must give way to the hollow when a wheel later sinks where it lies,
// and must follow its wheel without gaps or overlaps.
import assert from 'node:assert/strict';
import * as T from 'three';
import { RutField } from '../src/sim/world/ruts.ts';

globalThis.location = new URL('https://example.org/?track=salt');
const { tyreMarks } = await import('../crossing/tyreMarks.js');
const { ground } = await import('../crossing/drive.js');

const max = 40,
  marks = tyreMarks(new T.Scene(), max),
  soil = new RutField(),
  shade = [0.8, 0.8, 0.8];
const { position, mark } = marks.mesh.geometry.attributes;
const at = (n) => ({ x: position.getX(n), s: -position.getZ(n), strength: mark.getZ(n) });
const roll = (from, to, wheel = 0) => {
  const step = 0.18 * Math.sign(to - from);
  for (let i = 0; i < Math.round(Math.abs(to - from) / 0.18); i++)
    marks.roll(wheel, { x: 0, s: from + i * step }, { x: 0, s: from + (i + 1) * step }, 0.24, shade, soil);
};

roll(0, 3.6);
assert.equal(marks.mesh.geometry.drawRange.count, 20 * 6);
for (let q = 1; q < 20; q++)
  for (const side of [0, 1])
    assert.deepEqual(at(4 * q + side), at(4 * q - 2 + side), 'lengths share an edge');
for (let n = 0; n < 80; n++) {
  const height = position.getY(n) - ground(at(n).x, at(n).s);
  assert.ok(height > 0.01 && height < 0.04, 'marks lie on the ground');
}
assert.equal(at(0).strength, 0, 'a mark fades in');
assert.ok(at(40).strength > 0.9);

// The wheel digs in at 1.8 m. Nothing flat may be left over the hole, and the rest must stay.
soil.press(0, -1.8, 0, 0.12, 0.4, 0.2);
marks.sink(soil, [{ x: 0, s: 1.8 }]);
let over = 0,
  kept = 0;
for (let n = 4; n < 80; n++) {
  const { s, strength } = at(n);
  if (Math.abs(s - 1.8) < 0.25) {
    over++;
    assert.equal(strength, 0, `a mark still lies over the hole at ${s}`);
  } else if (Math.abs(s - 1.8) > 0.6) {
    kept++;
    assert.ok(strength > 0.9, `the mark at ${s} went too`);
  }
}
assert.ok(over >= 8 && kept >= 30);

// Rolling back over the same ground adds less each time, and never twists the ribbon.
marks.clear();
roll(5, 7);
roll(7, 5);
for (let q = 13; q < 21; q++) assert.equal(at(4 * q + 2).strength, 0.5, 'a second pass is fainter');
for (let q = 0; q < 22; q++) {
  const across = (n) => at(n + 1).x - at(n).x;
  assert.ok(across(4 * q) * across(4 * q + 2) > 0, 'twisted ribbon');
}
// A wheel that leaves the ground fades its ribbon out, and a full pool starts again from the oldest.
marks.lift(0);
assert.equal(at(4 * 21 + 2).strength, 0);
roll(20, 30, 1);
assert.equal(marks.mesh.geometry.drawRange.count, max * 6);
console.log('tyre marks ok');
