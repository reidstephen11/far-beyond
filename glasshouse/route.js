import { axis, branch, ends, span, clearing, level, tilt, ledges, hollows } from './forks.js';
export { branch, ends } from './forks.js';
import { SurfaceId as S } from '../src/data/surfaces.ts';
import { ramp } from '../playground/course.js';
import { perRow } from '../crossing/perRow.js';
const { abs, cos, sin, exp, max, min } = Math;
export const glass = new URLSearchParams(globalThis.location?.search).get('track') === 'glasshouse';
export const band = (s, l, r, f = 5) => ramp(l - f, l, s) * (1 - ramp(r, r + f, s));
const bell = (x) => exp(-x * x);
const mound = (x, c, w) => bell((x - c) / w);
export function line(s, b = 0) {
  if (s > 151) return axis(s, b);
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
export const base = perRow(
  (s) =>
    2.1 +
    grade(s, 15, 26, 0.075) +
    grade(s, 26, 60, 0.239) +
    grade(s, 67, 97, 0.268) +
    grade(s, 104, 140, 0.298),
);
export const stages = [
  [10, 'The cutting', 'Look for the high shoulder beside the wash. Leave space for the rear axle to follow.'],
  [
    63,
    'Stone bend',
    'The big slab rises on the right. Let one front tyre climb at a time and swing back across the worn seam.',
  ],
  [100, 'The pinch', 'Stay high beside the hole. A driver on the shelf can winch the next truck up.'],
  [
    150,
    'The fork',
    'Left takes West Spur to the bluff. Right drops into the clay wash. Both climbs need recovery gear.',
  ],
  [
    222,
    'The bench',
    'Use the clearing to line up a second truck. Keep one truck above the wash to pull the next.',
  ],
  [
    292,
    'The divide',
    'The left climb crosses Split Rock to the saddle. Right follows Red Gully down into Fern Hollow.',
  ],
  [
    362,
    'Last clearing',
    'Park a winch truck on firm ground. Set boards across the lip before the rear axle drops in.',
  ],
];
export const stageAt = (s) =>
  max(
    0,
    stages.findLastIndex(([j]) => s >= j),
  );
export function grid(s, i, b = 0) {
  const j = s + (s === 10 ? 0 : 2) - (i >= 3 ? 7.1 : 0);
  return [j, line(j, b) - line(j) + [0, -4.15, 4.15][i % 3]];
}
export const offset = (x, s) => x - line(s, branch(x, s));
export const last = Math.max(...ends);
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
// Only the ledges and pockets that reach this row of the track.
const nearLedges = perRow((s, b) => (s > 150 ? ledges[b] : beds).filter(([j]) => abs(j - s) <= 10));
const nearPockets = perRow((s, b) =>
  (s > 150 ? hollows[b] : pockets)
    .filter(([j, , len]) => abs(s - j) < len * 3.4)
    .map(([j, x, len, w, d, lean]) => [d * mound(s, j, len), x + lean * (s - j) + 0.07 * cos(1.76 * s), w]),
);
export function seam(a, s, colour = false, b = 0) {
  if (abs(a) > 6) return 0;
  let value = 0;
  for (const [j, d, side, h, len] of nearLedges(s, b)) {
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
const washed = perRow((s, b) =>
  s > 150
    ? (1 - clearing(s, b)) * ramp(157, 174, s) * (b === 0 ? 1.15 : b === 1 ? 1.52 : 1.88)
    : band(s, 27, 57, 8) + band(s, 70, 93) + band(s, 108, 137),
);
export function wash(a, s, b = 0) {
  if (abs(a) > 6) return 0;
  const active = washed(s, b);
  const u = a + 0.19 * cos(0.36 * s) + 0.096 * sin(1.02 * s + 0.52 * a);
  let cut =
    active * (0.108 * mound(u, -0.8, 0.36) + 0.12 * mound(u, 0.79, 0.38) - 0.07 * mound(u, 0.02, 0.55));
  for (const [depth, centre, w] of nearPockets(s, b)) cut += depth * mound(a, centre, w);
  return s > 151 ? cut * 0.78 : cut;
}
export const bog = (a, s, b = 0) =>
  s > 151
    ? (b === 2 ? 0.84 : b === 1 && s < 292 ? 0.73 : 0.38) * ramp(0.09, 0.54, wash(a, s, b))
    : 0.45 * band(s, 32, 54, 7) * ramp(0.17, 0.68, wash(a, s));
export const waterAt = () => null;
export const width = (s, sign = 1, b = 0) => verge(s, b, sign);
const verge = perRow((s, b, sign) => {
  if (s > 151) return span(s, b, sign);
  const apron = max(band(s, -7, 14, 12), band(s, 54, 67, 5), band(s, 91, 103, 6), ramp(134, 143, s));
  return (
    2.39 +
    0.22 * sin(s * 0.29 + sign) +
    0.18 * cos(s * 0.51 - sign) +
    apron * 5.12 +
    (sign > 0 ? 1.63 * band(s, 36, 43, 6) + 1.18 * band(s, 114, 119, 5) : 1.38 * band(s, 74, 82, 7))
  );
});
// Blend the two cuts only in the undriven ridge between them.
const top = base(151);
function extension(x, s, b) {
  const a = x - axis(s, b),
    d = abs(a),
    edge = d - span(s, b, Math.sign(a)),
    bay = clearing(s, b);
  const rough =
    0.029 * sin(x * 1.71 + s * 0.86) +
    0.029 * cos(x * 3.14 - s * 1.98) +
    0.019 * sin(s * 3.9 + 0.47 * x) +
    0.014 * cos(6.1 * x + 2.3 * s);
  const roll = tilt(s, b) + 0.048 * cos(0.245 * s);
  const rise =
    ramp(-0.45, 1.25, edge) * (0.61 + 0.23 * sin(0.38 * s + 0.7 * x) + 0.1 * cos(2.64 * x + s)) +
    ramp(0.2, 4.1, edge) * (1.1 + 0.58 * cos(0.17 * s + 0.23 * x)) +
    ramp(1, 17, edge) * (4.6 + 2.7 * sin(0.092 * s + 0.115 * x) + 1.53 * cos(0.38 * x - 0.14 * s));
  const outside =
    b === 0 && a < 0
      ? max(band(s, 176, 201, 12), band(s, 245, 270, 10), band(s, 321, 346, 9))
      : b === 2 && a > 0
        ? band(s, 360, 402, 14) * 0.55
        : 0;
  const drop = max(outside, ramp(ends[b] - 11, ends[b] + 2, s));
  const bank = rise * (1 - drop) - drop * ramp(0, 20, edge) * 13;
  return (
    top +
    level(s, b) +
    rough * (1 + 2.3 * ramp(0, 4, edge)) +
    0.068 * sin(0.5 * s + 0.24 * x) +
    (1 - 0.9 * bay) * roll * min(2.9, max(-2.9, a)) +
    bank +
    seam(a, s, false, b) -
    wash(a, s, b) -
    ramp(ends[b] + 7, ends[b] + 45, s) * 22
  );
}
export function height(x, s) {
  if (s <= 151) return approach(x, s);
  const b = branch(x, s);
  let y = extension(x, s, b);
  if (s < 166) {
    const y0 = approach(x, s);
    y = y0 + (y - y0) * ramp(151, 166, s);
  }
  if (s > 165 && abs(x - axis(s, b)) > 5) {
    const other = x > axis(s, b) ? b + 1 : b - 1;
    if (other >= 0 && other <= (s > 293 ? 2 : 1)) {
      const gap = abs(axis(s, other) - axis(s, b));
      const dist = abs(x - axis(s, b));
      if (gap > 10) y += 0.5 * ramp(max(5, gap * 0.18), gap * 0.5, dist) * (extension(x, s, other) - y);
    }
  }
  return y;
}
function approach(x, s) {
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
  const b = branch(x, s),
    a = x - line(s, b);
  if (abs(a) > width(s, Math.sign(a), b) + 0.34) return S.Grass;
  if (seam(a, s, true, b) > 0.22 || (band(s, 78, 81, 2) > 0.1 && a > 0.44)) return S.Rock;
  if (bog(a, s, b) > 0.29) return S.Mud;
  return wash(a, s, b) > 0.094 || band(s, 28, 51) > 0.48 ? S.Clay : S.Dirt;
}
const lengths = ends.map((end, b) => {
  const length = [0];
  let x = line(10, b),
    y = height(x, 10);
  for (let i = 1; i <= (end - 10) * 10; i++) {
    const s = 10 + i / 10,
      nx = line(s, b),
      ny = height(nx, s);
    length.push(length[i - 1] + Math.hypot(0.1, nx - x, ny - y));
    x = nx;
    y = ny;
  }
  return length;
});
export const summit = 10 + lengths[0].findIndex((n) => n >= 150) / 10;
export const metres = (s, b = 0) =>
  Math.floor(lengths[b][max(0, min(lengths[b].length - 1, Math.round((s - 10) * 10)))]);
