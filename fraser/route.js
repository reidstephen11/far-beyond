import { SurfaceId as S } from '../src/data/surfaces.ts';
import { ramp } from '../playground/course.js';

const params = new URLSearchParams(globalThis.location?.search);
export const fraser =
  import.meta.env.MODE === 'fraser' ||
  (import.meta.env.MODE !== 'tasmania' && params.get('track') === 'fraser');
const { sin, cos, abs, exp, min, max } = Math;
const bell = (x) => exp(-x * x);
const mix = (a, b, t) => a + (b - a) * t;
export const length = 1200;

// Compass turns in radians, spaced by metres along the wheel tracks.
// Integrate once so the odometer follows the bends, including the dune traverse.
const turns = [
  [0, 0],
  [16, 0],
  [45, -0.42],
  [68, -0.55],
  [93, 0.09],
  [117, 0.52],
  [145, -0.39],
  [165, -0.55],
  [189, 0.16],
  [220, 0.16],
  [251, 0.57],
  [282, -0.62],
  [301, -0.68],
  [345, 0.6],
  [369, 0.19],
  [390, -0.46],
  [413, 0.31],
  [438, 0.45],
  [460, -0.22],
  [490, -0.22],
  [514, -0.55],
  [548, 0.32],
  [575, 0.16],
  [630, -0.6],
  [696, 0.66],
  [748, 0.17],
  [810, -0.82],
  [847, -0.37],
  [906, 0.74],
  [955, 0.14],
  [987, -0.29],
  [1035, 0.84],
  [1070, 0.61],
  [1100, 0.04],
  [1145, -0.08],
  [1185, 0],
  [length, 0],
];
const north = [10],
  east = [0];
for (let i = 1, j = 1; i <= length * 4; i++) {
  const m = i / 4 - 0.125;
  while (m > turns[j][0]) j++;
  const [a, from] = turns[j - 1],
    [b, to] = turns[j];
  const angle = mix(from, to, ramp(a, b, m));
  north.push(north[i - 1] + 0.25 * cos(angle));
  east.push(east[i - 1] + 0.25 * sin(angle));
}
export const end = north.at(-1);
const sample = (values, m) => {
  const t = min(length, max(0, m)) * 4,
    k = Math.floor(t);
  return mix(values[k], values[k + 1] ?? values[k], t - k);
};
export const at = (m) => (m < 0 ? 10 + m : m > length ? end + m - length : sample(north, m));
const stations = [];
for (let i = 0, j = 0; i <= Math.ceil(end * 8); i++) {
  const s = i / 8;
  while (j < north.length - 2 && north[j + 1] < s) j++;
  stations.push(0.25 * (j + (s - north[j]) / (north[j + 1] - north[j])));
}
export const metres = (s) => {
  if (s < 10) return s - 10;
  if (s >= end) return length + s - end;
  const i = Math.floor(s * 8);
  return mix(stations[i], stations[i + 1], s * 8 - i);
};
export const line = (s) => sample(east, metres(s));
export const span = (s) => Math.hypot(1, line(s + 0.5) - line(s - 0.5));
export const offset = (x, s) => (x - line(s)) / span(s);
export const stages = [
  [0, 'Lake McKenzie', 'Follow the white sand along the lake. The wheel tracks turn left into the forest.'],
  [90, 'Rainforest', 'Stay in the wheel tracks. Look past the patches of sunlight for the next bend.'],
  [188, 'Fern Creek', 'Enter between the striped posts. The firmest sand runs just left of centre.'],
  [287, 'Satinay Bend', 'Ease off before the left turn. The roots on the outside bank leave little room.'],
  [
    449,
    'Palm Creek',
    'Use the right rut on the way in. Keep moving through the deeper water on the far side.',
  ],
  [555, 'Sandblow', 'Stop on the flat and set the tyres to 18 psi. Keep your speed up on the soft climb.'],
  [742, 'The Saddle', 'Follow the poles around the tall dune. Keep some speed for the second climb.'],
  [921, 'Ocean Drop', 'Slow down at the crest. Follow the wheel tracks down to the surf.'],
  [
    1090,
    'Seventy Five Mile Beach',
    'Follow the firmer sand beside the surf. Drive between the two orange flags.',
  ],
].map(([m, name, hint]) => ({ m, name, hint, stop: at(m), id: name.toLowerCase().replaceAll(' ', '-') }));
// A truck placed on a stop settles back a little: it is still at that stop.
export const stageAt = (s) => stages.findLast((h) => h.stop <= s + 0.6) ?? stages[0];
export const creeks = [
  { s: at(208), level: 2.4, width: 4.6, angle: 0.18, shelf: -0.45, depth: 0.32 },
  { s: at(474), level: 3.2, width: 6.5, angle: -0.24, shelf: 0.55, depth: 0.45 },
];
export const channel = (x, s, c) => {
  const a = x - line(c.s);
  return s - c.s - c.angle * a - 0.77 * sin(0.26 * a);
};
export const nearest = (s) => (s < at(340) ? creeks[0] : creeks[1]);
export const lakeEdge = (x, s) =>
  Math.hypot((x - 69) * 0.86, (s - 13) * 1.04) - 53 + 0.62 * sin(s * 0.23) + 0.9 * cos(x * 0.18);
export const coast = (s) => east.at(-1) + 11 + 1.8 * sin(0.032 * (s - end)) + 0.6 * sin(0.12 * s);
export const forest = (m) => ramp(28, 82, m) * (1 - ramp(526, 588, m));
export const width = (m) => 2.15 + 0.18 * sin(m * 0.18) + 0.17 * cos(m * 0.092) + 1.2 * (1 - forest(m));
export const groove = (u, m) =>
  abs(abs(u - 0.115 * sin(0.53 * m) - 0.085 * sin(0.21 * m)) - 0.79 - 0.033 * cos(0.37 * m));

function profile(m) {
  if (m < 550)
    return (
      1 +
      2.8 * ramp(33, 79, m) +
      1.3 * ramp(89, 133, m) -
      1.44 * ramp(145, 192, m) +
      3.62 * ramp(226, 282, m) -
      2.9 * ramp(315, 371, m) +
      1.9 * ramp(380, 413, m) -
      1.8 * ramp(418, 458, m) +
      1.32 * ramp(490, 540, m) +
      0.17 * sin(0.15 * m) * ramp(25, 60, m) * (1 - ramp(525, 550, m)) -
      0.3 * ramp(495, 550, m)
    );
  return (
    5.5 +
    14.2 * ramp(563, 684, m) -
    9.5 * ramp(695, 764, m) +
    16.7 * ramp(772, 921, m) -
    20.6 * ramp(925, 1040, m) -
    5.55 * ramp(1040, 1090, m)
  );
}
function dunes(x, s, m, u) {
  // Long arcs of sand spill downwind into shallow hollows. Let the outer
  // slopes fall away to the low timber line instead of enclosing the road.
  const a = abs(u),
    phase = 0.033 * s + 0.046 * x + 0.68 * sin(0.025 * s + 0.031 * x);
  const shoulder = sin(phase) + 0.22 * sin(2 * phase + 0.52);
  const slip = sin(0.027 * s - 0.054 * x + 0.74 * sin(0.045 * s));
  const rise = 4.9 * shoulder + 3.6 * slip + 2.6 * sin(0.062 * s + 0.02 * x);
  return (
    rise * ramp(2, 33, a) +
    ramp(2, 13, a) * (0.63 + 0.85 * sin(0.092 * s + 0.115 * x)) -
    ramp(19, 110, a) * (profile(m) - 5) * 0.83
  );
}
export function height(x, s) {
  const m = metres(s),
    u = offset(x, s),
    a = abs(u),
    f = forest(m),
    e = a - width(m);
  const bank =
    ramp(-0.18, 3.4, e) * (1.05 + 0.55 * cos(s * 0.23 + x * 0.12) + 0.23 * sin(1.4 * x + s * 0.41)) +
    ramp(0, 17, e) * (2 + 1.8 * sin(0.13 * s - 0.26 * x) + 1.1 * cos(0.24 * s + 0.13 * x));
  let y = profile(m) + bank * f;
  if (m < 116) {
    const d = lakeEdge(x, s);
    y = mix(
      y,
      min(1, d * 0.14) + ramp(9, 28, d) * (3.5 + sin(s * 0.19) + cos(x * 0.23)),
      ramp(1.8, 5.2, u) * (1 - ramp(72, 115, m)),
    );
    y += ramp(3, 17, -u) * (1 - f) * (1.62 + sin(0.09 * s + 0.4 * x));
  }
  if (m > 520) {
    y += dunes(x, s, m, u) * ramp(520, 615, m) * (1 - ramp(965, 1085, m));
    const d = coast(s) - x;
    const beach =
      min(0.92, d * 0.072) +
      ramp(23, 68, d) * (4.5 + 1.5 * sin(0.047 * s + 0.033 * x) + 0.76 * sin(0.11 * s + 0.13 * x));
    y = mix(y, beach, ramp(1040 - 35 * ramp(4, 34, u), 1090 - 50 * ramp(4, 34, u), m));
  }
  const rut = bell(groove(u, m) / 0.27);
  const grains =
    0.012 * sin(3.65 * s + x) + 0.025 * cos(0.71 * s + 1.21 * x) + 0.013 * sin(1.94 * s - 2.1 * x);
  y +=
    grains * (0.55 + f) +
    (0.09 * sin(0.61 * s + 0.42 * x) + 0.067 * sin(0.35 * s - 0.86 * x)) * f -
    rut * (0.042 + f * (0.066 + 0.037 * cos(0.32 * s + 0.73 * x))) * (1 - 0.56 * ramp(1060, 1100, m));
  const creek = nearest(s);
  if (abs(s - creek.s) < 42) {
    const d = abs(channel(x, s, creek)) - creek.width;
    const scour = ramp(1.12, 3.3, abs(u - creek.shelf));
    const bed =
      creek.level -
      creek.depth -
      0.53 * scour +
      0.08 * cos(x * 1.83 + s * 0.55) +
      grains +
      (0.64 + 0.52 * scour) * ramp(-2.4, 2, d);
    y = mix(bed, y, ramp(1.1, 11, d));
  }
  return y;
}
export function waterAt(x, s) {
  const c = nearest(s);
  if (abs(s - c.s) < 42 && abs(channel(x, s, c)) < c.width + 3 && height(x, s) < c.level) return c.level;
  if ((s < at(112) || s > at(995)) && height(x, s) < 0) return 0;
  return null;
}
export function flow(x, s, out) {
  const c = nearest(s);
  out.x = abs(s - c.s) < 25 ? (c === creeks[0] ? -1.1 : 1.65) : 0;
  out.z = -out.x * (c.angle + 0.2 * cos(0.26 * (x - line(c.s))));
  return out;
}
export function softness(x, s) {
  const m = metres(s),
    u = offset(x, s);
  return max(
    ramp(1.35, 2.6, abs(u)),
    ramp(545, 598, m) * (1 - ramp(1040, 1090, m)),
    forest(m) * (0.46 + 0.32 * sin(0.11 * m) + 0.19 * sin(0.21 * m + u)),
  );
}
export function surface(x, s) {
  const u = offset(x, s),
    m = metres(s);
  if (waterAt(x, s) !== null) return abs(u - nearest(s).shelf) > 2.2 ? S.SoftBed : S.Water;
  if (forest(m) > 0.55 && abs(u) > width(m) + 0.35) return S.Grass;
  return softness(x, s) > 0.53 ? S.Sand : S.Dirt;
}
export function progress(c) {
  const a = abs(offset(c.x, c.s)),
    m = metres(c.s),
    up = c.vehicle.up().y;
  if (a > (m < 550 ? 16 : 24) || c.s < -32 || m > length + 18) c.reason = 'Off the track';
  if (c.trip) return c.trip.progress(c);
  else if (a < 3 && up > 0.83 && c.depth < 0.02) c.retryAt = max(c.retryAt, stageAt(c.s).stop);
  if (m >= length && m < length + 7 && a < 4 && up > 0.67) c.phase = 'finished';
}
