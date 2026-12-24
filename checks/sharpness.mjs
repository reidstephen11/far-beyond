import assert from 'node:assert/strict';
import { sharpness } from '../crossing/sharpness.js';

const feed = (s, fps, times) => Array.from({ length: times }, () => s.reading(fps)).filter(Boolean).length;
// A slow spell lowers it to the floor, and a steady run brings it all the way back.
const a = sharpness(true);
assert.equal(feed(a, 30, 10), 3);
assert.equal(a.scale, 0.68);
assert.equal(feed(a, 60, 4), 0);
feed(a, 60, 30);
assert.equal(a.scale, 1);
assert.equal(feed(a, 60, 50), 0);
// Between the two limits nothing changes.
feed(a, 30, 1);
assert.equal(feed(a, 52, 100), 0);
// A machine that can only hold the lower sharpness tries again less and less often.
const b = sharpness(true);
b.reading(40);
let changes = 0;
for (let i = 0; i < 900; i++) if (b.reading(b.scale === 1 ? 40 : 60)) changes++;
assert.ok(changes <= 34, changes + ' changes in half an hour');
b.reset();
assert.equal(b.scale, 1);
// Phones, the TV and the open station keep the lower sharpness.
const c = sharpness(false);
feed(c, 30, 5);
assert.equal(feed(c, 60, 200), 0);
console.log('Sharpness drops, recovers, backs off and resets.');
