// Repeatable gradient noise. The same ground grows on every device.
const table = new Uint8Array(512);
{
  let seed = 90417;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const order = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  for (let i = 0; i < 512; i++) table[i] = order[i & 255];
}
const gx = new Float32Array(256),
  gy = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  gx[i] = Math.cos((i * Math.PI) / 128);
  gy[i] = Math.sin((i * Math.PI) / 128);
}

/** Smooth noise, about -1 to 1. */
export function noise(x, y) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = x - i,
    v = y - j;
  const a = i & 255,
    b = j & 255;
  const p = table[a] + b,
    q = table[a + 1] + b;
  const dot = (h, dx, dy) => gx[h] * dx + gy[h] * dy;
  const s = u * u * u * (u * (u * 6 - 15) + 10),
    t = v * v * v * (v * (v * 6 - 15) + 10);
  const top = dot(table[p], u, v) * (1 - s) + dot(table[q], u - 1, v) * s;
  const low = dot(table[p + 1], u, v - 1) * (1 - s) + dot(table[q + 1], u - 1, v - 1) * s;
  return 1.5 * (top * (1 - t) + low * t);
}

export function fbm(x, y, octaves) {
  let sum = 0,
    size = 0.5;
  for (let i = 0; i < octaves; i++) {
    sum += size * noise(x, y);
    // Turn each octave so the lattice never lines up.
    [x, y] = [1.62 * x + 1.19 * y + 7.3, 1.62 * y - 1.19 * x + 3.1];
    size *= 0.5;
  }
  return sum;
}

/** Sharp crests with rounded gullies between them, 0 to 1. */
export function ridged(x, y, octaves) {
  let sum = 0,
    size = 0.5,
    weight = 1;
  for (let i = 0; i < octaves; i++) {
    const n = (1 - Math.abs(noise(x, y))) ** 2 * weight;
    sum += size * n;
    weight = Math.min(1, n * 1.5);
    [x, y] = [1.63 * x + 1.2 * y + 5.7, 1.63 * y - 1.2 * x + 1.9];
    size *= 0.5;
  }
  return sum;
}

const { min, max } = Math;
export const ramp = (a, b, x) => {
  const t = min(1, max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const mix = (a, b, t) => a + (b - a) * t;
/** 1 between a and b, easing out over f beyond each end. */
export const band = (x, a, b, f) => ramp(a - f, a, x) * (1 - ramp(b, b + f, x));
export const smax = (a, b, k) => {
  const h = max(0, k - Math.abs(a - b)) / k;
  return max(a, b) + h * h * k * 0.25;
};
export const smin = (a, b, k) => -smax(-a, -b, k);
