import type { Vehicle } from '../sim/vehicle/vehicle';
import * as T from 'three';

// One repeatable tile for all finishes. R = mottled soil, G = fine grit,
// B = flecks thrown by the tyres, A = narrow rain streaks. Filter down in
// hardware so small marks fade out instead of sparkling in the chase camera.
export function surfaceTile() {
  const n = 512,
    pixels = new Uint8Array(n * n * 4);
  let seed = 1977;
  function rand() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const noise = new Float32Array(n * n);
  for (let i = 0; i < noise.length; i++) noise[i] = rand();
  const blend = (a: number, b: number, t: number) => a + (b - a) * t * t * (3 - 2 * t);
  function sample(x: number, y: number, cols: number, rows: number) {
    x *= cols;
    y *= rows;
    const i = x | 0,
      j = y | 0,
      k = (i + 1) % cols,
      a = j * n,
      b = ((j + 1) % rows) * n;
    return blend(blend(noise[a + i], noise[a + k], x - i), blend(noise[b + i], noise[b + k], x - i), y - j);
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4,
        u = x / n,
        v = y / n;
      pixels[i] =
        255 *
        (0.41 * sample(u, v, 8, 8) +
          0.27 * sample(u, v, 16, 16) +
          0.17 * sample(u, v, 32, 32) +
          0.1 * sample(u, v, 64, 64) +
          0.05 * rand());
      pixels[i + 1] = rand() * 255;
      pixels[i + 3] = 255 * (0.65 * sample(u, v, 128, 6) + 0.35 * sample(u, v, 32, 4));
    }
  // A cluster of small satellite drops beside each larger splash.
  for (let i = 0; i < 950; i++) {
    const x = rand() * n,
      y = rand() * n,
      r = 0.7 + 3.9 * rand() ** 4;
    for (let j = 0; j < 6; j++) {
      const radius = j === 0 ? r : 0.45 + rand() * 0.93;
      const d = j === 0 ? 0 : rand() * r * 6,
        cx = x + d,
        cy = y + d * (rand() - 0.42);
      const strength = 110 + 145 * rand();
      for (let a = Math.floor(cx - radius); a <= cx + radius + 1; a++)
        for (let b = Math.floor(cy - radius); b <= cy + radius + 1; b++) {
          const l = (((b + n) % n) * n + ((a + n) % n)) * 4 + 2;
          const alpha = Math.min(1, radius + 0.45 - Math.hypot(a - cx, b - cy));
          pixels[l] = Math.max(pixels[l], strength * alpha);
        }
    }
  }
  const map = new T.DataTexture(pixels, n, n);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

// Match the simulation's front left, front right, rear left, rear right.
// The four values carry visual wetness through the climb. A new run starts dry.
export function surfaceState() {
  let lastCar: Vehicle | undefined;
  const wet = new T.Vector4(0, 0, 0, 0),
    dirt = new T.Vector4(0, 0, 0, 0);
  function update(car: Vehicle, dt: number) {
    if (car !== lastCar) {
      wet.set(0, 0, 0, 0);
      lastCar = car;
    }
    const { front, sides, rear, wheels } = car.condition.dirt;
    dirt.set(front, sides, rear, wheels);
    for (let i = 0; i < 4; i++) {
      const depth = car.wheels[i].water;
      const splash = T.MathUtils.smoothstep(depth, 0.005, 0.36);
      const next = Math.max(splash, wet.getComponent(i) * Math.exp(-dt / 14));
      wet.setComponent(i, next);
    }
  }
  return { wet: { value: wet }, dirt: { value: dirt }, update };
}
