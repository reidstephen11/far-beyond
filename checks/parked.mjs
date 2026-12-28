// node_modules/.bin/vite-node checks/parked.mjs
// Parks a truck up and down a track and checks that it stays put. A place in running water, or too steep
// for the tyres to hold, is reported but doesn't fail. TRACK, VEHICLE and EVERY (metres) pick others.
import assert from 'node:assert/strict';
import * as T from 'three';

const { TRACK = 'wire-ridge', VEHICLE = 'shortie', EVERY = 33 } = process.env;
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
const { init, create, step } = await import('../crossing/simulation.js');
const { world } = await import('../crossing/world.js');
const R = await init(),
  built = world(new T.Scene());
await built.ready;

let held = 0;
// Once with the handbrake, and once with only the brakes that hold a truck when the pedals are let go.
for (const hold of [true, false])
  for (let s = 20; s < 420; s += +EVERY) {
    const c = create(R, built.obstacles, VEHICLE, s);
    const v = c.vehicle;
    step(c, { drive: 0.01, hold });
    for (let i = 0; i < 180; i++) step(c, { hold });
    const from = { ...v.position },
      nose = v.forward();
    let wet = 0;
    for (let i = 0; i < 600; i++) {
      step(c, { hold });
      wet = Math.max(wet, c.depth);
    }
    const crept = Math.hypot(v.position.x - from.x, v.position.z - from.z);
    const slope = Math.round((Math.asin(nose.y) * 180) / Math.PI);
    const tilt = v.tiltDeg();
    c.physics.free();
    if (wet > 0.02 || tilt > 16.5)
      console.log(`${s} m, ${slope}°, ${wet.toFixed(2)} m of water: moved ${crept.toFixed(2)} m`);
    else {
      assert.ok(
        crept < 0.03,
        `${s} m, ${slope}°: the parked truck crept ${crept.toFixed(2)} m in 10 seconds`,
      );
      held++;
    }
  }
assert.ok(held > 10);
console.log(`Stayed put at ${held} places`);
process.exit(0);
