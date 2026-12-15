import { SurfaceId as S } from '../src/data/surfaces.ts';
import { ramp } from '../playground/course.js';
const { abs, cos, sin, exp, max, min } = Math;
export const glass = new URLSearchParams(globalThis.location?.search).get('track') === 'glasshouse';
export const band = (s, l, r, f = 5) => ramp(l - f, l, s) * (1 - ramp(r, r + f, s));
const bell = (x) => exp(-x * x);
const mound = (x, c, w) => bell((x - c) / w);
export function line(s) {
  return (
    4.7 * ramp(19, 40, s) -
    7.35 * ramp(41, 65, s) +
    1.25 * ramp(66, 80, s) +
    6.8 * ramp(78, 97, s) -
    8.35 * ramp(101, 126, s) +
    4.45 * ramp(125, 144, s)
  );
}
// S is northing. Measure 150 m along the undulating centre of the climb.
function grade(s, start, stop, g) {
  const t = max(0, min(stop - start, s - start)),
    n = stop - start;
  return g * (t < 4 ? (t * t) / 8 : t > n - 4 ? n - 4 - (n - t) ** 2 / 8 : t - 2);
}
export const base = (s) =>
  2.1 +
  grade(s, 15, 26, 0.075) +
  grade(s, 26, 60, 0.239) +
  grade(s, 67, 97, 0.268) +
  grade(s, 104, 140, 0.298);
export const stages = [
  [10, 'The cutting', 'Look for the high shoulder beside the wash. Leave space for the rear axle to follow.'],
  [
    63,
    'Stone bend',
    'The big slab rises on the right. Let one front tyre climb at a time and swing back across the worn seam.',
  ],
  [100, 'The pinch', 'Stay high beside the hole. A driver on the shelf can winch the next truck up.'],
];
export const stageAt = (s) =>
  max(
    0,
    stages.findLastIndex(([j]) => s >= j),
  );
export const grid = (s, i) => [s + (s === 10 ? 0 : 2) - (i >= 3 ? 7.1 : 0), [0, -4.15, 4.15][i % 3]];
// The deep side of the wash migrates across the climb. These are individual
// scour pockets, specified at their mouths rather than a repeating waveform.
const pockets = [
  [30.4, -1.1, 2.6, 0.58, 0.22, -0.16],
  [35.8, 0.94, 3.4, 0.7, 0.42, 0.085],
  [41.6, -0.82, 2.35, 0.69, 0.63, 0.22],
  [44.2, -0.35, 1.8, 0.56, 0.38, 0.12],
  [49.3, 1.18, 3.9, 0.75, 0.72, -0.14],
  [53.4, 0.41, 2.9, 0.56, 0.31, -0.11],
  [56.3, -1.07, 2.1, 0.63, 0.27, -0.29],
  [74.5, 1.08, 2.3, 0.77, 0.32, 0.24],
  [82.4, -1.31, 2.74, 0.73, 0.36, -0.09],
  [88.6, -0.59, 2.1, 0.61, 0.31, 0.26],
  [110.5, 0.89, 3.24, 0.64, 0.37, 0.04],
  [115.2, -0.99, 2.36, 0.77, 0.56, 0.23],
  [119.1, -0.32, 1.7, 0.52, 0.35, 0.17],
  [124.7, 1.07, 2.9, 0.67, 0.52, -0.27],
  [132.4, -0.88, 1.65, 0.67, 0.28, -0.21],
];
// station, slant, high side, relief, distance to buried end
export const beds = [
  [37.8, 0.24, -1, 0.26, 2.7],
  [54.8, -0.3, 1, 0.31, 2.8],
  [73.7, -0.42, 1, 0.33, 4.5],
  [77.6, -0.36, 1, 0.62, 6.9],
  [80.1, -0.22, 1, 0.24, 4.7],
  [85.8, 0.47, -1, 0.56, 4.2],
  [91.9, 0.31, -1, 0.32, 2.9],
  [113.3, -0.32, 1, 0.41, 3.8],
  [121.2, 0.53, -1, 0.64, 5.1],
  [129.1, -0.32, 1, 0.58, 4.9],
  [131.8, -0.18, 1, 0.36, 3.2],
  [136.4, 0.32, -1, 0.46, 3.3],
];
export function seam(a, s, colour = false) {
  if (abs(a) > 6) return 0;
  let value = 0;
  for (const [j, d, side, h, len] of beds) {
    if (abs(j - s) > 10) continue;
    const t = s - j - a * d + 0.12 * sin(2.81 * a + j) + 0.055 * cos(5.31 * a - j);
    if (t < -1.6 || t > len + 0.65) continue;
    const hard = ramp(-0.34, 1.22, side * a + 0.17 * cos(3.4 * a + j));
    const fade = 1 - ramp(len * 0.23, len + 0.39 * sin(j + a * 3), t);
    const strength = h * (0.22 + 0.78 * hard) + 0.037 * sin(a * 6.13 + s) + 0.033 * cos(3.25 * a - j);
    const cap = ramp(-0.16, 0.83 - 0.61 * hard + 0.08 * cos(j + 4 * a), t) * fade;
    value += colour
      ? cap * (0.69 + 0.31 * hard)
      : strength * cap - (0.035 + 0.093 * hard) * mound(t, -0.37, 0.42);
  }
  return value * (1 - ramp(3, 6, abs(a)));
}
export function wash(a, s) {
  const active = band(s, 27, 57, 8) + band(s, 70, 93) + band(s, 108, 137);
  const u = a + 0.19 * cos(0.36 * s) + 0.096 * sin(1.02 * s + 0.52 * a);
  let cut =
    active * (0.108 * mound(u, -0.8, 0.36) + 0.12 * mound(u, 0.79, 0.38) - 0.07 * mound(u, 0.02, 0.55));
  for (const [j, x, len, w, d, lean] of pockets) {
    if (abs(s - j) < len * 3.4)
      cut += d * mound(s, j, len) * mound(a, x + lean * (s - j) + 0.07 * cos(1.76 * s), w);
  }
  return cut;
}
export const bog = (a, s) => 0.45 * band(s, 32, 54, 7) * ramp(0.17, 0.68, wash(a, s));
export const waterAt = () => null;
export function width(s, sign = 1) {
  const apron = max(band(s, -7, 14, 12), band(s, 54, 67, 5), band(s, 91, 103, 6), ramp(134, 143, s));
  return (
    2.39 +
    0.22 * sin(s * 0.29 + sign) +
    0.18 * cos(s * 0.51 - sign) +
    apron * 5.12 +
    (sign > 0 ? 1.63 * band(s, 36, 43, 6) + 1.18 * band(s, 114, 119, 5) : 1.38 * band(s, 74, 82, 7))
  );
}
export function height(x, s) {
  const a = x - line(s),
    d = abs(a),
    w = width(s, Math.sign(a)),
    edge = d - w;
  const n =
    0.034 * sin(x * 1.71 + s * 0.86) +
    0.027 * cos(x * 3.14 - s * 1.98) +
    0.019 * sin(s * 3.9 + 0.47 * x) +
    0.013 * cos(6.1 * x + 2.3 * s);
  const camber =
    0.048 * cos(s * 0.23) - 0.103 * band(s, 41, 51) + 0.13 * band(s, 74, 82) - 0.143 * band(s, 110, 121);
  const out = ramp(-0.44, 3.8, edge);
  const apron = max(band(s, -8, 14, 7), band(s, 55, 67, 5), band(s, 92, 103, 6), ramp(135, 143, s));
  const slope = 0.61 + 0.36 * sin(s * 0.107 + x * 0.35) + 0.18 * cos(s * 0.48 + a * 0.31);
  const open = ramp(0, 5, a) * max(band(s, 52, 69, 14), band(s, 90, 108, 12), ramp(130, 144, s));
  const bank =
    ramp(-0.48, 1.38, edge) * (0.52 + 0.26 * cos(s * 0.56 + x * 0.41) + 0.12 * sin(2.64 * x + s)) +
    out * (0.7 + slope) +
    ramp(1, 18, edge) * (3.4 + 2.7 * sin(s * 0.093 + x * 0.14) + 1.45 * cos(x * 0.38 - 0.14 * s)) +
    ramp(12, 54, edge) * (8 + 4 * cos(0.065 * s + x * 0.09));
  const rock = seam(a, s);
  const floor =
    base(s) +
    0.074 * sin(0.5 * s + 0.24 * x) +
    n * (1 + 2.4 * out) +
    (0.25 + 0.75 * (1 - apron)) * camber * min(2.8, max(-2.8, a)) +
    0.029 * sin(6.8 * a + s) * sin(0.87 * s - 1.71 * a) * (1 - apron);
  return (
    floor +
    rock -
    wash(a, s) +
    (1 - open) * bank -
    open * ramp(0, 14, edge) * (7 + 1.54 * slope) +
    ramp(-0.2, 1.4, edge) * 0.86 * band(s, 37, 51) * (a < 0 ? 1 : 0) +
    ramp(2, 18, edge) * 0.6 * sin(s * 0.45 + x * 0.9) -
    ramp(161, 191, s) * 15
  );
}
export function surface(x, s) {
  const a = x - line(s);
  if (abs(a) > width(s, Math.sign(a)) + 0.34) return S.Grass;
  if (seam(a, s, true) > 0.22 || (band(s, 78, 81, 2) > 0.1 && a > 0.44)) return S.Rock;
  if (bog(a, s) > 0.29) return S.Mud;
  return wash(a, s) > 0.094 || band(s, 28, 51) > 0.48 ? S.Clay : S.Dirt;
}
const length = [0];
for (let i = 1; i <= 1560; i++) {
  const p = 10 + (i - 1) / 10,
    s = p + 0.1;
  length.push(length[i - 1] + Math.hypot(0.1, line(s) - line(p), height(line(s), s) - height(line(p), p)));
}
export const summit = 10 + length.findIndex((n) => n >= 150) / 10;
export const metres = (s) => min(150, Math.floor(length[max(0, min(1560, Math.round((s - 10) * 10)))]));
