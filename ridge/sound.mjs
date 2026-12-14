// Wire Ridge surroundings: the distance curves at the four listening places, both ways.
// node_modules/.bin/vite-node ridge/sound.mjs
import assert from 'node:assert/strict';
import { river, road } from '../crossing/drive.js';
import { proximityLevel, windLevel } from '../src/audio/mix.ts';
import { audioTuning } from '../src/data/audio.ts';
import { air, open, peak, water } from './soundscape.js';
const range = audioTuning.ambience.creek.range;
// The levels the shared ambience plays on the ridge at station s.
const edge = (s) => Math.max(0, Math.abs(river(road(s), s)) - 9);
const creek = (s) => proximityLevel(water(edge(s)), range);
const wind = (s) => windLevel(air(s));
const most = (f, a, b) => Math.max(...Array.from({ length: 41 }, (_, i) => f(a + ((b - a) * i) / 40)));
const least = (f, a, b) => Math.min(...Array.from({ length: 41 }, (_, i) => f(a + ((b - a) * i) / 40)));
const rows = [10, 24, 43, 60, 76, 100, 140, 160, 192, 222, 248, 300, 345, 380, 405, 420].map((s) => [
  s,
  creek(s).toFixed(2),
  wind(s).toFixed(2),
]);
console.table(rows.map(([s, c, w]) => ({ station: s, water: c, wind: w })));

// 1. Paperbark Crossing: water grows to the ford, eases at the top, recedes on the climb.
assert.ok(creek(10) > 0.1 && creek(10) < creek(24) && creek(24) < creek(43));
assert.ok(Math.abs(creek(43) - peak) < 0.01, 'ford peak');
assert.ok(creek(43) < 0.6, 'the ford no longer plays the creek at full strength');
assert.ok(creek(60) < creek(52) && creek(76) < creek(60) && creek(76) < 0.2);
assert.equal(most(creek, 100, 420), 0, 'no river above the Elbow');
// 2. Pig Hollow: still air, no water.
assert.equal(most(wind, 136, 172), 0);
// 3. The open edges breathe; Big Red stays low enough to hear revs and wheelspin.
assert.ok(least(wind, 188, 202) >= 0.44, 'the Window');
assert.ok(most(wind, 214, 236) <= 0.17, 'Big Red');
assert.ok(least(wind, 244, 265) >= 0.47, 'the Tilt');
assert.ok(most(wind, 300, 325) <= 0.17, 'Split Gully');
assert.ok(least(wind, 337, 361) >= 0.47, 'the Staircase');
assert.ok(least(wind, 405, 420) >= 0.55, 'the last spur');
assert.ok(most(wind, 0, 440) <= 0.6, 'a little wind, never a gale');
// 4. The shared curves give back exactly the intended levels.
for (let s = 0; s <= 440; s += 0.7) assert.ok(Math.abs(wind(s) - open(s)) < 1e-9);
for (let d = 0; d <= 60; d += 0.3) {
  const near = Math.max(0, 1 - d / range);
  assert.ok(Math.abs(proximityLevel(water(d), range) - peak * (1 - (1 - near * near) ** 1.6)) < 1e-9);
}
// 5. Forward and in reverse: position alone sets the level, with no step a stop,
// a retry or backing up could hear as a jump.
const step = 0.05;
let previous = [creek(0), wind(0)],
  biggest = [0, 0];
const forward = [];
for (let s = step; s <= 440; s += step) {
  const now = [creek(s), wind(s)];
  forward.push([s, now]);
  biggest = biggest.map((b, i) => Math.max(b, Math.abs(now[i] - previous[i])));
  previous = now;
}
for (const [s, heard] of forward.reverse()) assert.deepEqual([creek(s), wind(s)], heard);
assert.ok(biggest[0] < 0.01 && biggest[1] < 0.005, 'smooth over ' + step + ' m: ' + biggest);
console.log(
  'Wire Ridge sound curves passed · largest change per 5 cm',
  biggest.map((b) => b.toFixed(4)),
);
