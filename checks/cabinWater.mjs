import assert from 'node:assert/strict';
import { cabinSpaces } from '../src/data/cabins.ts';
import { CabinWater, cabinLevel, cabinLow } from '../src/sim/vehicle/cabinWater.ts';
const roster = [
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
  'gq',
  'jeep',
];

// No driving: each cabin sits still in water that comes up to 40 cm over its floor.
const dt = 1 / 60;
const level = { y: 0, right: 0, up: 1, back: 0 };
for (const id of roster) {
  const space = cabinSpaces[id];
  assert.ok(space, id + ' needs a cabin space');
  const cabin = new CabinWater(space);
  const outside = space.floor + (space.sill ? 0.3 : 0.4);
  const run = (seconds, water, pose = level) => {
    for (let t = 0; t < seconds; t += dt) {
      const before = cabin.depth;
      cabin.update(pose, water, dt);
      assert.ok(Math.abs(cabin.depth - before) < 0.02, id + ' level jumps');
    }
    return cabin.depth;
  };
  assert.equal(run(1, space.floor - 0.05), 0, id + ' dry until the floor is under');
  const first = run(1, outside);
  assert.ok(first > 0 && first < 0.01, id + ' starts as a trickle');
  const later = run(19, outside);
  assert.ok(later > 0.05 && later < 0.16, id + ' part full after 20 s: ' + later.toFixed(3));
  const full = run(300, outside);
  assert.ok(Math.abs(space.floor + full - outside) < 0.01, id + ' evens out with the creek');
  assert.ok(run(5, null) > full - 0.12, id + ' does not empty at once');
  assert.equal(run(200, null), 0, id + ' drains dry');
  console.log(
    id.padEnd(10),
    'after 1 s',
    (first * 100).toFixed(1),
    'cm · 20 s',
    (later * 100).toFixed(1),
    'cm',
  );
}

// Over an open doorway it comes in much faster.
const willys = new CabinWater(cabinSpaces.willys);
for (let t = 0; t < 3; t += dt) willys.update(level, cabinSpaces.willys.sill + 0.15, dt);
assert.ok(willys.depth > 0.25, 'open doorway');

// Leaning, on its side and upside down, the same water stays level and inside the cabin.
const s = cabinSpaces.shortie;
for (const angle of [0, 0.2, 0.7, Math.PI / 2, 2.5, Math.PI]) {
  const pose = { y: 3, right: Math.sin(angle), up: Math.cos(angle), back: 0 };
  let last = cabinLow(s, pose);
  for (const depth of [0.01, 0.05, 0.2, 0.6, 1.2]) {
    const now = cabinLevel(s, pose, depth);
    assert.ok(Number.isFinite(now) && now > last, 'more water stands higher');
    last = now;
  }
}
assert.ok(Math.abs(cabinLevel(s, level, 0.2) - s.floor - 0.2) < 0.001);
console.log('Cabin water: trickles in, evens out, drains.');
