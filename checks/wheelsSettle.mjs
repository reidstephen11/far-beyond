// node_modules/.bin/vite-node checks/wheelsSettle.mjs
// Trucks standing on rocks, pedals released. A wheel on the edge of a rock used to lose its foothold and
// find it again for as long as the truck stood there, jumping up to 27 cm many times a second.
// TRACK and SPOTS (metres,side;...) pick others.
import assert from 'node:assert/strict';
import * as T from 'three';

const { TRACK = 'coffs', SPOTS = '24,0;36,1.2;96,0;180,-1.2;200,-1' } = process.env;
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

/** How many times a length turns back by more than 8 mm. */
function turns(lengths) {
  let n = 0,
    way = 0,
    end = lengths[0];
  for (const x of lengths) {
    if ((x - end) * way > 0) end = x;
    else if (Math.abs(x - end) > 0.008) {
      if (way) n++;
      way = Math.sign(x - end);
      end = x;
    }
  }
  return n;
}

let most = 0;
for (const id of ['rodeo', 'shortie', 'xlt'])
  for (const spot of SPOTS.split(';')) {
    const [s, side] = spot.split(',').map(Number);
    const c = create(R, built.obstacles, id, s, side);
    const lengths = [[], [], [], []];
    step(c, { drive: 0.01 });
    // The first two seconds are for coming to rest.
    for (let i = 0; i < 300; i++) {
      step(c, {});
      if (i >= 120) c.vehicle.wheels.forEach((w, k) => lengths[k].push(w.suspension));
    }
    c.physics.free();
    const n = Math.max(...lengths.map(turns));
    most = Math.max(most, n);
    assert.ok(n <= 15, `${id} at ${s} m, ${side} m across: a wheel bounced ${n} times in 3 seconds`);
  }
console.log('Wheels settle on the rocks, at most', most, 'turns in 3 seconds');
process.exit(0);
