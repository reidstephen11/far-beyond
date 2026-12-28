// node_modules/.bin/vite-node checks/engineCoast.mjs
// Lifting off the throttle: no engine may drop far below its own idle while the revs fall.
// RIG=xlt,prado checks only those. The revs come from the game's own drivetrain.
import assert from 'node:assert/strict';
import { EngineSynth } from '../src/audio/engine/engineSynth.ts';
import { engineSynthTunings } from '../src/data/audio.ts';
import { vehicles } from '../src/data/vehicles.ts';
import { createDrivetrainState, updateDrivetrain } from '../src/sim/vehicle/drivetrain.ts';

const RATE = 48000;
const STEP = 1 / 60;
const FRAMES_PER_WINDOW = 6;
const LIFT = 2;
const END = 7;
/** Healthy engines dip 0 to 7 dB below idle here; the silent ones fell 9 to 18. */
const LIMIT = -8;
const db = (x) => 20 * Math.log10(x + 1e-9);
const only = process.env.RIG?.split(',');
const quiet = [];

for (const [id, { tuning }] of Object.entries(vehicles)) {
  if (only && !only.includes(id)) continue;
  for (const top of [4, 16]) {
    const synth = new EngineSynth(RATE, undefined, engineSynthTunings[id]);
    const d = createDrivetrainState();
    const buf = new Float32Array(RATE * STEP);
    const levels = [];
    let sum = 0;
    let frames = 0;
    let liftRpm = 0;
    for (let t = 0; t < END; t += STEP) {
      const on = t < LIFT;
      const throttle = on ? 0.9 : 0;
      const speed = on ? (top * t) / LIFT : Math.max(0, top - 6 * (t - LIFT));
      updateDrivetrain(tuning, d, { throttle, reverse: false, speed, enginePower: 1 }, STEP);
      assert.ok(d.engineRunning, `${id} stalled at ${t.toFixed(2)} s`);
      if (on) liftRpm = d.rpm;
      synth.process(buf, {
        rpm: d.rpm,
        load: d.load,
        throttle,
        running: d.engineRunning,
        misfire: 0,
        shaftHz: 0,
        whine: 0,
      });
      for (const x of buf) sum += x * x;
      if (++frames === FRAMES_PER_WINDOW) {
        levels.push({ t, level: db(Math.sqrt(sum / (frames * buf.length))) });
        sum = 0;
        frames = 0;
      }
    }
    const min = (from, to) => Math.min(...levels.filter((l) => l.t > from && l.t <= to).map((l) => l.level));
    const idle = min(END - 1, END);
    const drop = min(LIFT + 0.1, END - 1) - idle;
    console.log(
      id.padEnd(10),
      `${top} m/s, ${Math.round(liftRpm)} rpm`.padEnd(18),
      drop.toFixed(1),
      'dB against idle',
    );
    if (drop < LIMIT) quiet.push(`${id} from ${top} m/s: ${drop.toFixed(1)} dB`);
  }
}
assert.deepEqual(quiet, [], 'engines that go quiet off the throttle');
