import * as original from './opening.js';
import { SurfaceId as S } from '../src/data/surfaces.ts';
import { ramp } from '../playground/course.js';

export const offline = import.meta.env.MODE === 'tasmania';
export const tas = offline || new URLSearchParams(globalThis.location?.search).get('track') === 'tasmania';
// Only the slick lanes on Soapstone Drop and the Corkscrew are clay. The gravel still bites.
export const skidGrip = { [S.Clay]: { slideGrip: 0.64, sideGrip: 0.034 } };
const { abs, min, max, sin, cos, exp, sqrt, hypot } = Math;
const bell = (x) => exp(-x * x);
export const band = (v, a, b, f = 4) => ramp(a - f, a, v) * (1 - ramp(b, b + f, v));
// Northing is monotonic. Integrate the road heading every 10 cm so the
// distance markers still measure the road around the two hairpins.
const N = 12001,
  east = new Float64Array(N),
  north = new Float64Array(N);
function heading(m) {
  if (m < 286)
    return 0.31 * band(m, 190, 212, 19) - 0.8 * band(m, 242, 252, 25) + 0.29 * band(m, 274, 277, 9);
  if (m < 365) return 0.27 * band(m, 352, 356, 9);
  if (m < 516)
    return -0.43 * band(m, 393, 402, 21) + 0.55 * band(m, 437, 447, 22) - 0.4 * band(m, 481, 490, 19);
  if (m < 704)
    return (
      0.22 * band(m, 540, 562, 20) -
      0.29 * band(m, 585, 611, 19) +
      0.39 * band(m, 646, 658, 22) -
      0.22 * band(m, 686, 691, 13)
    );
  if (m < 830) return 0;
  if (m < 966)
    return (
      -1.08 * ramp(831, 848, m) +
      2.16 * ramp(856, 880, m) -
      2.16 * ramp(915, 941, m) +
      1.08 * ramp(949, 966, m)
    );
  return (
    0.21 * band(m, 983, 992, 16) -
    0.18 * band(m, 1012, 1035, 12) +
    0.24 * band(m, 1058, 1063, 15) -
    0.28 * band(m, 1098, 1109, 17) +
    0.34 * band(m, 1133, 1149, 17) -
    0.28 * band(m, 1181, 1184, 15)
  );
}
north[0] = 10;
east[0] = original.line(10);
for (let i = 1; i <= 1580; i++) {
  const s = north[i - 1] + 0.1;
  const a = original.line(s) - east[i - 1];
  north[i] = s - 0.1 + sqrt(0.01 - a * a);
  east[i] = original.line(north[i]);
}
const factor = (north[1580] - 10) / 154;
for (let i = 1; i <= 1580; i++) {
  north[i] = 10 + (north[i] - 10) / factor;
  east[i] = original.line(north[i]);
}
function buildPath(bend) {
  for (let i = 1581; i < N; i++) {
    const m = i * 0.1 - 0.05;
    const h = m >= 704 && m < 830 ? bend * (-band(m, 738, 749, 23) + band(m, 785, 796, 23)) : heading(m);
    east[i] = east[i - 1] + 0.1 * sin(h);
    north[i] = north[i - 1] + 0.1 * cos(h);
  }
}
let low = 0,
  high = 1.56;
for (let k = 0; k < 23; k++) {
  const mid = (low + high) / 2;
  buildPath(mid);
  if (north[8300] - north[7040] > 96) low = mid;
  else high = mid;
}
export const end = north[N - 1];
const sample = (array, m) => {
  if (m <= 0) return array[0];
  if (m >= 1200) return array[N - 1];
  const i = Math.floor(m * 10);
  return array[i] + (m * 10 - i) * (array[i + 1] - array[i]);
};
export const at = (m) => (m < 0 ? 10 + m : m > 1200 ? end + (m - 1200) : sample(north, m));
const mapping = new Float64Array(Math.ceil(end * 20) + 2);
for (let i = 0, j = 0; i < mapping.length; i++) {
  const s = i * 0.05;
  while (j < N - 2 && north[j + 1] < s) j++;
  mapping[i] = (j + (s - north[j]) / (north[j + 1] - north[j])) * 0.1;
}
export function station(s) {
  if (s <= 10) return s - 10;
  if (s >= end) return 1200 + s - end;
  const i = Math.floor(s * 20);
  return mapping[i] + (s * 20 - i) * (mapping[i + 1] - mapping[i]);
}
export const metres = (s) => min(1200, max(0, Math.round(station(s))));
export const line = (s) => (s <= 164 ? original.line(s) : sample(east, station(s)));
export const splitX = east[7040];
export const fork = (s) => s > at(704) && s < at(830);
export function offset(x, s) {
  const a = x - line(s),
    b = x - splitX;
  return fork(s) && abs(b) < abs(a) ? b : a;
}
export const scale = (s) => (s <= 164 ? 1 : max(1, hypot(1, (line(s + 0.25) - line(s - 0.25)) * 2)));
export const hills = (m) => (m > 163 && m < 268) || (m > 832 && m < 962);
export const level = (m) => (m < 286 ? 0 : m < 375 ? -18 : m < 830 ? 7 : -19);
export const channel = (x, s) =>
  s - at(324) - 0.075 * (x - line(at(324))) - 0.21 * sin((x - line(at(324))) * 0.71);
const nextHoles = [
  [
    521,
    530,
    584,
    'Twin Drains',
    1,
    'Ride just outside the deeper wheel marks. The raised middle can catch the underside.',
  ],
  [
    601,
    612,
    674,
    'The Elbow',
    -1,
    'Start left. At the drowned stump the old ruts run into a ditch. Look for gravel on the right.',
  ],
  [
    969,
    978,
    1015,
    'Deadfall',
    1,
    'A broken end in the bank gives away a log. Cross it slowly and leave room for the rear wheels.',
  ],
  [
    1021,
    1027,
    1072,
    'The Sump',
    -1,
    'The right bank has washed away under the reeds. Look for a firm exit on the left.',
  ],
  [
    1078,
    1084,
    1148,
    'The Long Pull',
    1,
    'Start beside the gravel on the right and cross near the split trunk. Winch from the posts above the lip if you stop.',
  ],
].map(([m, start, finish, name, side, hint]) => ({
  m,
  start,
  finish,
  name,
  side,
  hint,
  stop: at(m),
  from: at(start),
  to: at(finish),
}));
export const holes = [
  ...original.holes.map((h) => ({ ...h, m: metres(h.stop), start: station(h.from), finish: station(h.to) })),
  ...nextHoles,
];
export const stages = [
  ...holes,
  ...[
    [
      158,
      'Soapstone Drop',
      'Brake early. If the wheels lock, ease off to steer. The pale gravel on the left grips better.',
    ],
    [
      286,
      'Split Log Creek',
      'The current runs right. Look for standing ripples above two rocks. The gravel bends left of the first, then right of the second.',
    ],
    [374, 'The Spillway', 'Three granite steps ahead. Let one wheel climb first. Use boards if you hang up.'],
    [
      704,
      'Windthrow',
      'Left follows a longer bench. The narrow track to the right saves 30 m but has a stone step. Both lead to the Corkscrew.',
    ],
    [
      830,
      'The Corkscrew',
      'Use low range before the tight bends. Ease off the brakes to steer. Watch for roots on the lower turn.',
    ],
    [
      1160,
      'Breaker Head',
      'Follow the lighthouse beam. Stop between the white posts beside the keeper’s shed.',
    ],
  ].map(([m, name, hint]) => ({ m, name, hint, stop: at(m) })),
].sort((a, b) => a.stop - b.stop);
export const stageAt = (s) => stages.findLast((h) => h.stop <= s + 0.15) ?? stages[0];
export const holeAt = (s) => holes.findLast((h) => h.stop <= s) ?? holes[0];
export function bank(s, dir) {
  if (s <= 164) return original.bank(s, dir);
  const m = station(s);
  return (
    scale(s) *
    (3.03 +
      0.13 * sin(m * 0.8 + dir) +
      0.14 * sin(0.33 * m) +
      0.61 * band(m, 531, 677, 10) +
      0.6 * band(m, 975, 1154, 9) +
      0.68 * band(m, 840, 949, 9) +
      1.82 * ramp(1161, 1183, m) +
      1.21 * band(m, 286, 351, 12))
  );
}
export const rut = original.rut;
export const shelf = (m) => -2.23 * band(m, 319, 325, 11);
export const rocks = [
  [0.22, 317, 1.08, 1.09, 0.405],
  [-4.0, 326, 1.02, 0.93, 0.38],
  [0.91, 335.1, 1.55, 1.15, 0.295],
];
function rockRise(a, m) {
  let lift = 0;
  for (const [x, t, w, d, h] of rocks) {
    const j = a - x,
      k = m - t;
    const r = ((j + 0.25 * k) / w) ** 2 + ((k - 0.35 * j) / d) ** 2;
    lift += h * (1 - ramp(0.12, 1.62, r));
  }
  return lift;
}
function ford(x, s, m, a) {
  const u = channel(x, s);
  const side = abs(a),
    d = abs(u);
  const cross = 1 - ramp(10.6, 16.9, d);
  const bar = 1 - ramp(1.43, 2.32, abs(a - shelf(m)));
  const pocket = 0.17 * bell((a - 2.45) / 2.2) * bell((u - 0.2) / 3.65);
  const gravel =
    -0.936 +
    0.247 * bar +
    0.032 * cos(1.27 * x - 0.91 * s) +
    0.022 * sin(2.83 * x + 0.68 * s) -
    pocket +
    rockRise(a, m);
  const bankY = 0.43 + 0.035 * cos(s * 0.85) + 0.06 * sin(a * 2) + 0.44 * ramp(4, 14, side);
  return -18 + gravel * cross + (1 - cross) * bankY + ramp(17, 31, d) * (0.08 + 0.48 * ramp(4, 8, side));
}
export function flow(x, s, out) {
  out.z = 0;
  out.x = 0;
  if (s > at(297) && s < at(350)) {
    const u = channel(x, s);
    out.x = (1.04 + 0.38 * bell(u / 5)) * (1 - ramp(8, 14, abs(u)));
    out.z = -out.x * (0.07 + 0.12 * cos(0.71 * x));
  }
  return out;
}
const useRamp = (x, a, b) => max(0, min(1, (x - a) / (b - a)));
function grade(m, a, b) {
  const v = useRamp(m, a, b);
  if (v < 0.12) return (v * v) / (0.24 * 0.88);
  if (v > 0.88) return 1 - (1 - v) ** 2 / (0.24 * 0.88);
  return (v - 0.06) / 0.88;
}
export function profile(m) {
  if (m < 286) return 1.38 - 11.85 * grade(m, 166, 221) - 7.15 * grade(m, 220, 267);
  if (m < 365) return -17.62;
  if (m < 516)
    return -17.62 + 7.13 * grade(m, 376, 411) + 10.2 * grade(m, 410, 462) + 7.55 * grade(m, 461, 510);
  if (m < 704) return 7.26;
  if (m < 830) return 7.26 + 2.3 * band(m, 743, 791, 35);
  if (m < 966)
    return (
      7.26 -
      9.2 * grade(m, 837, 865) -
      4.3 * grade(m, 864, 890) -
      7.7 * grade(m, 901, 929) -
      4.8 * grade(m, 929, 960)
    );
  return -18.74 + 2.18 * grade(m, 1155, 1186);
}
export function drains(m, a) {
  if (m < 162) {
    return (
      0.082 * bell((a + 0.74) / 0.35) * band(m, 19, 25, 4) +
      0.178 * bell((a + 0.76) / 0.48) * band(m, 67, 73, 4) +
      0.241 * bell((a - 0.86) / 0.45) * band(m, 121, 135, 6)
    );
  }
  const pair = bell((abs(a) - 0.78) / 0.38);
  if (m < 600) return 0.27 * pair * band(m, 540, 573, 6);
  if (m < 696)
    return (0.105 * pair + 0.32 * bell((a + 1.4) / 0.58) * band(m, 645, 658, 5)) * band(m, 619, 665, 6);
  if (m < 1021)
    return (
      -0.2 * bell((m - 997 - 0.66 * a) / 0.395) * bell(a / 3) +
      0.11 * bell((a - 0.57) / 0.39) * band(m, 989, 1006)
    );
  if (m < 1077) return 0.365 * bell((a - 1.33) / 0.72) * band(m, 1039, 1056, 7);
  return 0.394 * bell((a - 0.97 * sin((m - 1114) * 0.117)) / 0.56) * band(m, 1095, 1137, 6);
}
function plain(a, m, h, rough) {
  const side =
    h === holes[4] ? -1 + 2 * ramp(632, 647, m) : h === holes[7] ? 1 - 2 * ramp(1102, 1119, m) : h.side;
  const core = abs(a + 0.43 * side + 0.14 * sin(0.45 * m));
  const wet = band(m + 0.24 * cos(1.91 * a), h.start + 2.3, h.finish - 2.9, 5.4);
  const lip = 1 - 0.6 * ramp(0.9, 2.6, core) - 0.4 * ramp(2, 3.69, core);
  const levelled = 0.25 + (h === holes[3] ? 0.32 : h === holes[4] ? 0.36 : 0.39);
  return (
    rough - 0.052 * bell(rut(a, m) * 3.3) - wet * lip * (levelled + 0.045 * cos(0.4 * m - a)) - drains(m, a)
  );
}
export function height(x, s) {
  const m = station(s);
  if (s <= 164) return original.height(x, s) - drains(m, x - line(s));
  const a = offset(x, s),
    scaleX = scale(s),
    lateral = a / scaleX;
  const d = abs(lateral),
    edge = (abs(a) - bank(s, Math.sign(a))) / scaleX;
  // Project onto the tangent of the sloping road. A constant altitude across
  // a map row would make the outside of a sharp turn fall away like a cliff.
  const along = ((line(s + 0.25) - line(s - 0.25)) * 2) / scaleX;
  const z = hills(m) ? profile(m + along * max(-6, min(6, a))) : profile(m);
  const grain =
    sin(x * 2.5 + s * 0.73) * 0.022 + cos(x * 4.12 - s * 1.87) * 0.013 + sin(x * 6 + s * 4.5) * 0.007;
  const rough = grain + 0.027 * sin(m * 0.58 + x * 0.33);
  const high =
    ramp(-0.45, 1.2, edge) * (0.21 + 0.087 * sin(m * 0.7 + x) + 0.08 * cos(3 * x - s * 1.2) + grain * 2) +
    ramp(0.41, 3.45, edge) * (0.72 + 0.39 * cos(m * 0.37 + x * 0.19) + 0.19 * sin(m * 0.96)) +
    ramp(1, 29, edge) * (6.1 + 3.5 * cos(m * 0.098 + x * 0.13) + 1.55 * cos(x * 0.32));
  const open = band(m, 515, 697, 19) + ramp(946, 974, m);
  const country =
    high * (1 - 0.7 * open) - ramp(1162, 1200, m) * ramp(7, 13, d) * 11.4 - 10 * ramp(1213, 1223, m);
  let y = z + rough - 0.062 * bell(rut(lateral, m) * 3.5);
  if (m > 279 && m < 372) {
    const w = band(m, 291, 360, 11);
    return (y + country) * (1 - w) + ford(x, s, m, a) * w;
  }
  if ((m >= 516 && m < 696) || (m >= 966 && m < 1159)) {
    const h = holeAt(s);
    if (h.start > 500) y = z + plain(lateral, m, h, rough);
  }
  if (hills(m)) {
    const upper = band(m, 851, 878, 12),
      lower = band(m, 915, 943, 12);
    y += max(-3.5, min(3.5, lateral)) * (0.089 * upper - 0.067 * lower + 0.055 * band(m, 222, 254, 12));
    y += 0.101 * bell((m - 936 - 0.71 * lateral) / 0.34) + 0.083 * bell((m - 938 + 0.34 * lateral) / 0.3);
    y -=
      0.093 *
      bell((lateral - 1.08 * sin(0.18 * m)) / 0.44) *
      (m < 286 ? band(m, 170, 260, 7) : band(m, 839, 955, 7));
  }
  if (m > 374 && m < 516) {
    for (const [p, dir] of [
      [404, 1],
      [438, -1],
      [479, 1],
    ]) {
      const t = m - p + 0.61 * dir * lateral;
      y += band(t, 0.48, 3, 0.73) * (0.137 + 0.068 * sin(dir * a)) * (1 - ramp(3, 4, d));
    }
  }
  if (fork(s)) {
    const shortcut = abs(x - splitX) < abs(x - line(s));
    if (shortcut)
      y += 0.232 * band(m, 775, 781, 1.48) * bell(a / 2.7) + 0.105 * bell((m - 775 + a * 0.61) / 0.52);
    else y += 0.094 * max(-3, min(3, lateral)) * band(m, 744, 794, 16);
  }
  return y + country;
}
export function waterAt(x, s) {
  const m = station(s);
  if (m > 286 && m < 360) return abs(channel(x, s)) < 16 && height(x, s) < -18 ? -18 : null;
  if (m < 0 || m > 1156 || (m > 155 && m < 521) || (m > 685 && m < 969)) return null;
  const l = level(m);
  return abs(x - line(s)) < 4.1 && height(x, s) < l ? l : null;
}
export function softness(x, s) {
  const m = station(s),
    a = abs(offset(x, s)) / scale(s);
  if (m < 158) return original.softness(x, s);
  if (hills(m)) return 0.95;
  if (m > 300 && m < 352) return 0.65;
  const h = holeAt(s);
  return 0.34 + 0.65 * band(m, h.start, h.finish, 4) * (1 - ramp(0.95, 2.31, a));
}
export function surface(x, s) {
  const m = station(s),
    a = offset(x, s),
    d = abs(a) / scale(s);
  if (s <= 164) return original.surface(x, s);
  if (m > 300 && m < 344) {
    if (rockRise(a, m) > 0.04) return S.Rock;
    return abs(a - shelf(m)) < 1.71 ? S.Gravel : S.Water;
  }
  if (abs(a) > bank(s, Math.sign(a))) return S.Grass;
  if (hills(m)) return (m < 286 && a < -0.9) || d > 2.2 ? S.Gravel : S.Clay;
  if (m > 374 && m < 516) return [404, 438, 479].some((t) => abs(m - t) < 4) ? S.Rock : S.Gravel;
  const h = holeAt(s);
  if (h.start > 500 && m > h.start + 1 && m < h.finish - 3.2) {
    if (abs(m - 997 - a * 0.66) < 0.32) return S.Wood;
    if (drains(m, a) > 0.15 && m > 1030) return S.BlackSoil;
    if (d < 1.15 && sin(m * 0.22) < 0.53) return S.Mud;
    return d > 1.8 ? S.Gravel : S.Water;
  }
  return S.Gravel;
}
export function progress(c) {
  const a = abs(offset(c.x, c.s)) / scale(c.s),
    m = station(c.s);
  if (c.s < -33 || m > 1211 || a > (m > 298 && m < 356 ? 15 : 9.5)) c.reason = 'Off the track';
  if (c.vehicle.up().y < 0.73) return;
  if (m > 742 && m < 793) c.shortcut = abs(c.x - splitX) < abs(c.x - line(c.s));
  if (c.trip) return c.trip.progress(c);
  const stage = stageAt(c.s);
  if (c.s >= stage.stop - 0.04 && a < 4.6 && c.depth < 0.04) c.retryAt = max(c.retryAt, stage.stop);
  if (m >= 1198 && m <= 1208 && a < 2.14 && abs(c.v) < 0.58) {
    c.vehicle.switchOff();
    c.phase = 'finished';
  }
}
