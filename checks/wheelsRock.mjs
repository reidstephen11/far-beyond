// node_modules/.bin/vite-node checks/wheelsRock.mjs
// Trucks hung up on rocks, rocked back and forth with the pedals in low range with both lockers in. A wheel
// beside a rock was drawn sinking through it and popping back up, about 15 cm in 0.06 s, with the body still.
// TRACK, SPOTS (metres,side;...) and VEHICLES pick others.
import assert from 'node:assert/strict';
import * as T from 'three';

const {
  TRACK = 'cruiser',
  SPOTS = '55,0.3;58,-1.2;58,0.3;62,0.3',
  VEHICLES = 'f150,rodeo,shortie',
} = process.env;
globalThis.location = { pathname: '/', search: '?track=' + TRACK };
const image = () => {
  const on = {};
  return {
    width: 4,
    height: 4,
    style: {},
    addEventListener: (k, f) => (on[k] = f),
    removeEventListener() {},
    decode: async () => {},
    set src(_) {
      setTimeout(() => on.load?.call(this), 0);
    },
  };
};
globalThis.Image = function () {
  return image();
};
const pixels = {
  createImageData: () => ({ data: { set() {} } }),
  createLinearGradient: () => ({ addColorStop() {} }),
  createRadialGradient: () => ({ addColorStop() {} }),
  getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
};
const context = new Proxy(pixels, { get: (t, k) => t[k] || (() => {}) });
globalThis.document = { createElementNS: image, createElement: () => ({ getContext: () => context }) };
const { init, create, step, operate } = await import('../crossing/simulation.js');
const { world } = await import('../crossing/world.js');
const R = await init(),
  built = world(new T.Scene());
await built.ready;

/** Steps a jump is measured over, and how far a wheel may be drawn moving in that time under a still body (m). */
const STEPS = 4,
  JUMP = 0.07;
let jumps = 0,
  travel = 0;
for (const id of VEHICLES.split(','))
  for (const spot of SPOTS.split(';')) {
    const [s, side] = spot.split(',').map(Number);
    const c = create(R, built.obstacles, id, s, side),
      v = c.vehicle;
    for (const k of ['range', 'front', 'rear']) operate(c, k);
    const drawn = [[], [], [], []],
      mounts = [[], [], [], []];
    // Steps the truck has been all but still: a wheel rolling over rocks does move this fast.
    let still = 0;
    for (let i = 0; i < 900; i++) {
      step(c, { drive: Math.floor(i / 50) % 2 ? 0.7 : -0.7, axis: Math.sin(i / 90) * 0.6 });
      if (c.phase !== 'driving' || v.tiltDeg() > 50) break;
      still = Math.abs(v.speed) < 0.6 ? still + 1 : 0;
      v.wheels.forEach((w, k) => {
        const hub = v.tuning.wheels[k];
        drawn[k].push(w.drawn);
        mounts[k].push(v.localToWorld(hub.x, hub.y, hub.z).y);
        if (i < 60 || drawn[k].length <= STEPS || still < 15) return;
        const moved = Math.abs(w.drawn - drawn[k].at(-1 - STEPS));
        if (Math.abs(mounts[k].at(-1) - mounts[k].at(-1 - STEPS)) > 0.02) return;
        travel = Math.max(travel, moved);
        if (moved < JUMP) return;
        jumps++;
        drawn[k].length = mounts[k].length = 0;
      });
    }
    c.physics.free();
  }
console.log(
  'Rocking on rocks:',
  jumps,
  'wheel jumps, at most',
  Math.round(travel * 100),
  'cm in',
  STEPS,
  'steps',
);
assert.equal(jumps, 0, 'a wheel jumped up or down while the body hardly moved');
process.exit(0);
